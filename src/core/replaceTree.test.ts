import { describe, expect, it } from 'vitest'
import type { ClipNode } from './clipboardTree'
import { extractTree } from './clipboardTree'
import type { Canvas } from './model'
import { addChild, createCanvas, setCollapsed, setStyle, updateContent } from './operations'
import { addRelation, relationsOf } from './relations'
import { setNote, setNoteType } from './note'
import { replaceTree } from './replaceTree'

const node = (label: string, children: ClipNode[] = []): ClipNode => ({
  content: [{ type: 'text', text: label }],
  style: {},
  collapsed: false,
  children,
})

/** 根(甲(甲一), 乙)，甲為紅色且收合 */
function sample() {
  let file = createCanvas('畫布 1', '根', 100)
  const a = addChild(file, file.rootId, 100)
  file = updateContent(a.canvas, a.nodeId!, [{ type: 'text', text: '甲' }], 100)
  const a1 = addChild(file, a.nodeId!, 100)
  file = updateContent(a1.canvas, a1.nodeId!, [{ type: 'text', text: '甲一' }], 100)
  const b = addChild(file, file.rootId, 100)
  file = updateContent(b.canvas, b.nodeId!, [{ type: 'text', text: '乙' }], 100)
  file = setStyle(file, a.nodeId!, { background: '#f00' }, 100)
  file = setCollapsed(file, a.nodeId!, true, 100)
  return { file, a: a.nodeId!, a1: a1.nodeId!, b: b.nodeId! }
}

const shape = (file: ReturnType<typeof sample>['file']) => {
  const show = (tree: ClipNode): unknown => [
    tree.content.map((s) => (s.type === 'text' ? s.text : '')).join(''),
    tree.children.map(show),
  ]
  return show(extractTree(file, file.rootId)!)
}

/** n 層單線節點鏈（#140） */
function chain(n: number) {
  const canvas = createCanvas('畫布 1', 'n0', 0)
  let parent = canvas.nodes[canvas.rootId]
  for (let i = 1; i < n; i++) {
    const child = { ...parent, id: `n${i}`, parentId: parent.id, children: [], content: [{ type: 'text' as const, text: `n${i}` }] }
    parent.children = [child.id]
    canvas.nodes[child.id] = child
    parent = child
  }
  return { canvas, last: parent.id }
}

/** 根 → a → b，b 的子節點又指回 a（不合法的循環資料） */
function cyclic(): Canvas {
  let canvas: Canvas = createCanvas('畫布 1', '主題', 0)
  const a = addChild(canvas, canvas.rootId, 0)
  const b = addChild(a.canvas, a.nodeId!, 0)
  canvas = b.canvas
  const bNode = canvas.nodes[b.nodeId!]
  return { ...canvas, nodes: { ...canvas.nodes, [bNode.id]: { ...bNode, children: [a.nodeId!] } } }
}

describe('replaceTree', () => {
  it('內容與結構相同時回傳原檔案', () => {
    const { file } = sample()
    expect(replaceTree(file, extractTree(file, file.rootId)!, 200)).toBe(file)
  })

  it('同層級同內容的節點沿用 ID、樣式、收合；移動後也能對應', () => {
    const { file, a, a1, b } = sample()
    const next = replaceTree(file, node('根', [node('乙'), node('甲', [node('甲一')]), node('丙')]), 200)
    expect(shape(next)).toEqual(['根', [['乙', []], ['甲', [['甲一', []]]], ['丙', []]]])
    const root = next.nodes[next.rootId]
    expect(root.id).toBe(file.rootId)
    expect(root.children.slice(0, 2)).toEqual([b, a])
    expect(next.nodes[a].style).toEqual({ background: '#f00' })
    expect(next.nodes[a].collapsed).toBe(true)
    expect(next.nodes[a].children).toEqual([a1])
    expect(next.nodes[a1].updatedAt).toBe(100)
    const added = next.nodes[root.children[2]]
    expect(added.style).toEqual({})
    expect(added.updatedAt).toBe(200)
  })

  it('內容修改時依位置沿用；刪除的節點移除；沒有子節點時取消收合', () => {
    const { file, a, a1, b } = sample()
    const next = replaceTree(file, node('根改', [node('甲改')]), 200)
    expect(shape(next)).toEqual(['根改', [['甲改', []]]])
    expect(next.nodes[a].style).toEqual({ background: '#f00' })
    expect(next.nodes[a].collapsed).toBe(false)
    expect(next.nodes[a1]).toBeUndefined()
    expect(next.nodes[b]).toBeUndefined()
    expect(Object.keys(next.nodes)).toHaveLength(2)
  })

  it('5000 層單線節點鏈也能套用，沿用原節點（#140）', () => {
    const { canvas, last } = chain(5000)
    let tree = node('改')
    for (let i = 4998; i >= 0; i--) tree = node(`n${i}`, [tree])
    const next = replaceTree(canvas, tree, 200)
    expect(Object.keys(next.nodes)).toHaveLength(5000)
    expect(next.nodes[last].content).toEqual([{ type: 'text', text: '改' }])
    expect(next.nodes.n4998).toBe(canvas.nodes.n4998)
  })
})

describe('備註類型', () => {
  it('套用時有備註的節點保留原本的備註類型', () => {
    const { file, a } = sample()
    const target = { kind: 'node', id: a } as const
    const typed = setNoteType(setNote(file, target, [{ type: 'text', text: '備註' }], 100), target, 't1', 100)
    const next = replaceTree(typed, node('根', [{ ...node('甲改', [node('甲一')]), note: [{ type: 'text', text: '新備註' }] }, node('乙')]), 200)
    expect(next.nodes[a].noteType).toBe('t1')
    const cleared = replaceTree(typed, node('根', [node('甲改', [node('甲一')]), node('乙')]), 200)
    expect('noteType' in cleared.nodes[a]).toBe(false)
  })
})

describe('循環資料（#140）', () => {
  it('套用時每個舊節點只走一次', () => {
    const canvas = cyclic()
    const result = replaceTree(canvas, node('根', [node('甲')]), 100)
    expect(Object.keys(result.nodes)).toHaveLength(2)
  })
})

describe('關聯線（#175）', () => {
  it('套用後兩端節點都還在的線保留，有一端被移除的線刪除', () => {
    const { file, a, a1, b } = sample()
    const keep = addRelation(file, a, b, 100)
    const drop = addRelation(keep.canvas, a1, b, 100)
    // 改掉乙的文字並移除甲一：甲、乙依位置沿用原 ID
    const next = replaceTree(drop.canvas, node('根', [node('甲'), node('乙改')]), 200)
    const relations = relationsOf(next)
    expect(Object.keys(relations)).toEqual([keep.relationId])
    expect(next.nodes[b]).toBeDefined()
  })

  it('內容沒有變化時線不變', () => {
    const { file, a, b } = sample()
    const linked = addRelation(file, a, b, 100).canvas
    expect(replaceTree(linked, extractTree(linked, linked.rootId)!, 200)).toBe(linked)
  })
})

describe('套用 Markdown 時的備註', () => {
  it('備註依內容更新；沒有變化時回傳原畫布', () => {
    const { file, a } = sample()
    const withNote = { ...node('根', [{ ...node('甲', [node('甲一')]), note: [{ type: 'text' as const, text: '新備註' }] }, node('乙')]) }
    const next = replaceTree(file, withNote, 200)
    expect(next.nodes[a].note).toEqual([{ type: 'text', text: '新備註' }])
    expect(replaceTree(next, withNote, 300)).toBe(next)
    const cleared = replaceTree(next, node('根', [node('甲', [node('甲一')]), node('乙')]), 400)
    expect('note' in cleared.nodes[a]).toBe(false)
  })
})

describe('標籤', () => {
  it('標籤以新節點樹為準：加上、移除都算變化，相同時回傳原畫布', () => {
    const { file: canvas, a } = sample()
    const ids: Record<string, string> = { 待辦: 't1' }
    const idOf = (name: string) => ids[name]
    const tree = extractTree(canvas, canvas.rootId)!
    expect(replaceTree(canvas, tree, 200, idOf)).toBe(canvas)
    tree.children[0].tags = [{ name: '待辦' }]
    const tagged = replaceTree(canvas, tree, 200, idOf)
    expect(tagged.nodes[a].tags).toEqual(['t1'])
    expect(tagged.nodes[a].style).toEqual(canvas.nodes[a].style)
    const back = extractTree(canvas, canvas.rootId)!
    expect(replaceTree(tagged, back, 300, idOf).nodes[a].tags).toBeUndefined()
  })
})
