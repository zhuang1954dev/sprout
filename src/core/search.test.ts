import { describe, expect, it } from 'vitest'
import type { NodeBox } from './layout'
import type { Canvas, MindNode, Segment } from './model'
import { addChild, createFile } from './operations'
import { addRelation, updateRelation } from './relations'
import { isSearchActive, searchCanvas } from './search'

const text = (value: string): Segment[] => [{ type: 'text', text: value }]

function setup() {
  let canvas = createFile('根').canvases[0]
  const root = canvas.rootId
  let r = addChild(canvas, root)
  canvas = r.canvas
  const a = r.nodeId!
  r = addChild(canvas, a)
  canvas = r.canvas
  const a1 = r.nodeId!
  r = addChild(canvas, root)
  canvas = r.canvas
  const b = r.nodeId!
  // 由上到下：a（y=0）、a1（y=50）、根（y=100）、b（y=200）
  const box = (x: number, y: number): NodeBox => ({ x, y, width: 40, height: 20, side: 'right' })
  const boxes: Record<string, NodeBox> = { [a]: box(100, 0), [a1]: box(200, 50), [root]: box(0, 100), [b]: box(100, 200) }
  return { canvas, root, a, a1, b, boxes }
}

const patch = (canvas: Canvas, id: string, value: Partial<MindNode>): Canvas => ({
  ...canvas,
  nodes: { ...canvas.nodes, [id]: { ...canvas.nodes[id], ...value } },
})

const ids = (canvas: Canvas, keyword: string, tagIds: string[], boxes: Record<string, NodeBox>) =>
  searchCanvas(canvas, { keyword, tagIds }, boxes).map((hit) => hit.id)

describe('isSearchActive', () => {
  it('關鍵字只有空白且沒有標籤時不篩選', () => {
    expect(isSearchActive({ keyword: '  ', tagIds: [] })).toBe(false)
    expect(isSearchActive({ keyword: 'a', tagIds: [] })).toBe(true)
    expect(isSearchActive({ keyword: '', tagIds: ['t'] })).toBe(true)
  })
})

describe('searchCanvas', () => {
  it('沒有篩選時沒有結果', () => {
    const { canvas, boxes } = setup()
    expect(searchCanvas(canvas, { keyword: ' ', tagIds: [] }, boxes)).toEqual([])
  })

  it('關鍵字比對節點內容，不分大小寫，前後空白不算', () => {
    let { canvas, a, b, boxes } = setup()
    canvas = patch(canvas, a, { content: text('REST API') })
    canvas = patch(canvas, b, { content: text('其他') })
    expect(ids(canvas, ' api ', [], boxes)).toEqual([a])
  })

  it('只比對文字樣式標籤中的文字，不比對標籤本身', () => {
    let { canvas, a, boxes } = setup()
    canvas = patch(canvas, a, { content: text('<span style="color:#e03131">重點</span>') })
    expect(ids(canvas, '重點', [], boxes)).toEqual([a])
    expect(ids(canvas, 'color', [], boxes)).toEqual([])
  })

  it('中間的空白照原樣比對', () => {
    let { canvas, a, b, boxes } = setup()
    canvas = patch(canvas, a, { content: text('a b') })
    canvas = patch(canvas, b, { content: text('ab') })
    expect(ids(canvas, 'a b', [], boxes)).toEqual([a])
  })

  it('關鍵字比對節點備註', () => {
    let { canvas, b, boxes } = setup()
    canvas = patch(canvas, b, { note: text('會議紀錄') })
    expect(ids(canvas, '紀錄', [], boxes)).toEqual([b])
  })

  it('不比對公式與圖片', () => {
    let { canvas, a, boxes } = setup()
    canvas = patch(canvas, a, {
      content: [{ type: 'formula', latex: 'x^2' }, { type: 'image', assetId: 'img', width: 10, height: 10 }],
    })
    expect(ids(canvas, 'x^2', [], boxes)).toEqual([])
    expect(ids(canvas, 'img', [], boxes)).toEqual([])
  })

  it('公式前後的文字不會接在一起', () => {
    let { canvas, a, boxes } = setup()
    canvas = patch(canvas, a, { content: [...text('ab'), { type: 'formula', latex: 'x' }, ...text('cd')] })
    expect(ids(canvas, 'bc', [], boxes)).toEqual([])
  })

  it('連結比對顯示的文字，不比對網址；行內記號不算', () => {
    let { canvas, a, b, boxes } = setup()
    canvas = patch(canvas, a, { content: text('[官網](https://example.com)') })
    canvas = patch(canvas, b, { content: text('**重要**事項') })
    expect(ids(canvas, '官網', [], boxes)).toEqual([a])
    expect(ids(canvas, 'example', [], boxes)).toEqual([])
    expect(ids(canvas, '重要事項', [], boxes)).toEqual([b])
  })

  it('關鍵字比對線的標籤與備註', () => {
    const { canvas: base, a, b, a1, boxes } = setup()
    const first = addRelation(base, a, b, 1)
    const second = addRelation(first.canvas, a1, b, 1)
    let canvas = updateRelation(second.canvas, first.relationId!, { label: '依賴' }, 2)
    canvas = updateRelation(canvas, second.relationId!, { note: text('依賴說明') }, 2)
    const hits = searchCanvas(canvas, { keyword: '依賴', tagIds: [] }, boxes)
    expect(hits.every((hit) => hit.kind === 'relation')).toBe(true)
    expect(hits.map((hit) => hit.id).sort()).toEqual([first.relationId, second.relationId].sort())
  })

  it('標籤為任一符合', () => {
    let { canvas, a, a1, b, boxes } = setup()
    canvas = patch(canvas, a, { tags: ['t1'] })
    canvas = patch(canvas, a1, { tags: ['t2', 't3'] })
    canvas = patch(canvas, b, { tags: ['t3'] })
    expect(ids(canvas, '', ['t1', 't2'], boxes)).toEqual([a, a1])
  })

  it('關鍵字和標籤同時使用時兩者都要符合', () => {
    let { canvas, a, b, boxes } = setup()
    canvas = patch(canvas, a, { content: text('待辦'), tags: ['t1'] })
    canvas = patch(canvas, b, { content: text('待辦') })
    expect(ids(canvas, '待辦', ['t1'], boxes)).toEqual([a])
  })

  it('勾選標籤時線一律不符合', () => {
    const { canvas: base, a, b, boxes } = setup()
    const added = addRelation(base, a, b, 1)
    let canvas = updateRelation(added.canvas, added.relationId!, { label: '待辦' }, 2)
    canvas = patch(canvas, a, { content: text('待辦'), tags: ['t1'] })
    expect(searchCanvas(canvas, { keyword: '待辦', tagIds: ['t1'] }, boxes)).toEqual([{ kind: 'node', id: a }])
  })

  it('被收合隱藏的節點也會比對', () => {
    let { canvas, a, a1, boxes } = setup()
    canvas = patch(canvas, a, { collapsed: true })
    canvas = patch(canvas, a1, { content: text('隱藏') })
    expect(ids(canvas, '隱藏', [], boxes)).toEqual([a1])
  })

  it('依位置由上到下排序，高度相同時由左到右', () => {
    let { canvas, root, a, a1, b, boxes } = setup()
    for (const id of [root, a, a1, b]) canvas = patch(canvas, id, { content: text('項目') })
    expect(ids(canvas, '項目', [], boxes)).toEqual([a, a1, root, b])
    const sameRow = { ...boxes, [b]: { ...boxes[b], x: -100, y: 100 } }
    expect(ids(canvas, '項目', [], sameRow)).toEqual([a, a1, b, root])
  })

  it('線依標籤所在的位置和節點一起排序', () => {
    const { canvas: base, root, a, b, boxes } = setup()
    // 根（y=100）到 b（y=200）的線，標籤在終點附近
    const added = addRelation(base, root, b, 1)
    let canvas = updateRelation(added.canvas, added.relationId!, { label: '項目', labelPosition: 0.9 }, 2)
    for (const id of [root, a, b]) canvas = patch(canvas, id, { content: text('項目') })
    expect(ids(canvas, '項目', [], boxes)).toEqual([a, root, added.relationId, b])
  })
})
