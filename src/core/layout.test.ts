import { describe, expect, it } from 'vitest'
import { computeLayout, NOTE_GAP } from './layout'
import type { Measure } from './layout'
import type { Canvas } from './model'
import { addChild, createCanvas, setCollapsed } from './operations'

const W = 100
const H = 20
const fixed: Measure = () => ({ width: W, height: H })
const opts = { hGap: 40, vGap: 10 }

function withChildren(file: Canvas, parentId: string, count: number) {
  const ids: string[] = []
  for (let i = 0; i < count; i++) {
    const r = addChild(file, parentId, 0)
    file = r.canvas
    ids.push(r.nodeId!)
  }
  return { file, ids }
}

function centerY(box: { y: number; height: number }) {
  return box.y + box.height / 2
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

describe('computeLayout', () => {
  it('根節點中心在原點', () => {
    const file = createCanvas('畫布 1', '主題', 0)
    const boxes = computeLayout(file, fixed, opts)
    expect(boxes[file.rootId]).toEqual({ x: -50, y: -10, width: W, height: H, side: 'root' })
    expect(Object.keys(boxes)).toHaveLength(1)
  })

  it('邏輯圖：子節點全部在右邊並垂直置中', () => {
    const base = { ...createCanvas('畫布 1', '主題', 0), layout: 'logic' as const }
    const { file, ids } = withChildren(base, base.rootId, 3)
    const boxes = computeLayout(file, fixed, opts)
    expect(ids.map((id) => boxes[id].side)).toEqual(['right', 'right', 'right'])
    expect(ids.map((id) => boxes[id].x)).toEqual([90, 90, 90])
    expect(ids.map((id) => boxes[id].y)).toEqual([-40, -10, 20])
  })

  it('心智圖：前一半在右邊，其餘在左邊', () => {
    const base = createCanvas('畫布 1', '主題', 0)
    const { file, ids } = withChildren(base, base.rootId, 3)
    const boxes = computeLayout(file, fixed, opts)
    expect(ids.map((id) => boxes[id].side)).toEqual(['right', 'right', 'left'])
    expect(boxes[ids[0]].x).toBe(90)
    expect(boxes[ids[2]].x).toBe(-190)
    expect(centerY(boxes[ids[0]]) + centerY(boxes[ids[1]])).toBe(0)
    expect(centerY(boxes[ids[2]])).toBe(0)
  })

  it('左邊的子孫繼續往左展開', () => {
    const base = createCanvas('畫布 1', '主題', 0)
    let { file, ids } = withChildren(base, base.rootId, 2)
    const r = addChild(file, ids[1], 0)
    file = r.canvas
    const boxes = computeLayout(file, fixed, opts)
    expect(boxes[r.nodeId!].side).toBe('left')
    expect(boxes[r.nodeId!].x).toBe(boxes[ids[1]].x - opts.hGap - W)
  })

  it('子樹高度會撐開同層節點的間距', () => {
    const base = { ...createCanvas('畫布 1', '主題', 0), layout: 'logic' as const }
    let { file, ids } = withChildren(base, base.rootId, 2)
    file = withChildren(file, ids[0], 3).file
    const boxes = computeLayout(file, fixed, opts)
    // ids[0] 子樹高 80，ids[1] 高 20，兩者間距 10，總高 110
    expect(centerY(boxes[ids[0]])).toBe(-55 + 40)
    expect(centerY(boxes[ids[1]])).toBe(-55 + 80 + 10 + 10)
  })

  it('子節點群對齊父節點中心', () => {
    const base = { ...createCanvas('畫布 1', '主題', 0), layout: 'logic' as const }
    let { file, ids } = withChildren(base, base.rootId, 2)
    const grand = withChildren(file, ids[1], 2)
    file = grand.file
    const boxes = computeLayout(file, fixed, opts)
    const parentCenter = centerY(boxes[ids[1]])
    const childCenters = grand.ids.map((id) => centerY(boxes[id]))
    expect((childCenters[0] + childCenters[1]) / 2).toBe(parentCenter)
    expect(grand.ids.map((id) => boxes[id].x)).toEqual([230, 230])
  })

  it('收合節點的子孫不出現也不佔空間', () => {
    const base = { ...createCanvas('畫布 1', '主題', 0), layout: 'logic' as const }
    let { file, ids } = withChildren(base, base.rootId, 2)
    const grand = withChildren(file, ids[0], 3)
    file = setCollapsed(grand.file, ids[0], true, 0)
    const boxes = computeLayout(file, fixed, opts)
    for (const id of grand.ids) expect(boxes[id]).toBeUndefined()
    expect(ids.map((id) => boxes[id].y)).toEqual([-25, 5])
  })

  it('使用 measure 回傳的各節點尺寸', () => {
    const base = { ...createCanvas('畫布 1', '主題', 0), layout: 'logic' as const }
    const { file, ids } = withChildren(base, base.rootId, 1)
    const measure: Measure = (node) =>
      node.id === file.rootId ? { width: 200, height: 40 } : { width: 60, height: 30 }
    const boxes = computeLayout(file, measure, opts)
    expect(boxes[file.rootId]).toMatchObject({ x: -100, y: -20, width: 200, height: 40 })
    expect(boxes[ids[0]]).toMatchObject({ x: 140, y: -15, width: 60, height: 30 })
  })

  it('預設間距 hGap 40、vGap 12', () => {
    const base = { ...createCanvas('畫布 1', '主題', 0), layout: 'logic' as const }
    const { file, ids } = withChildren(base, base.rootId, 2)
    const boxes = computeLayout(file, fixed)
    expect(boxes[ids[0]].x).toBe(90)
    expect(boxes[ids[1]].y - boxes[ids[0]].y).toBe(H + 12)
  })

  it('2000 層單線節點鏈也能排版（#133）', () => {
    let file: Canvas = { ...createCanvas('畫布 1', '主題', 0), layout: 'logic' }
    let parentId = file.rootId
    for (let i = 1; i < 2000; i++) {
      const r = addChild(file, parentId, 0)
      file = r.canvas
      parentId = r.nodeId!
    }
    const boxes = computeLayout(file, fixed, opts)
    expect(Object.keys(boxes)).toHaveLength(2000)
    expect(boxes[parentId]).toEqual({ x: -50 + 1999 * (W + 40), y: -10, width: W, height: H, side: 'right' })
  })
})

describe('循環資料（#140）', () => {
  it('排版時每個節點只放一次', () => {
    expect(Object.keys(computeLayout(cyclic(), () => ({ width: 100, height: 20 })))).toHaveLength(3)
  })
})

describe('備註框', () => {
  /** 只有 noted 中的節點有寬 160、高 30 的備註框 */
  const withNote = (noted: Set<string>): Measure => (node) =>
    noted.has(node.id) ? { width: W, height: H, note: { width: 160, height: 30 } } : { width: W, height: H }

  it('備註框在節點正下方水平置中，留 NOTE_GAP 間距', () => {
    const file = createCanvas('畫布 1', '主題', 0)
    const boxes = computeLayout(file, withNote(new Set([file.rootId])), opts)
    const root = boxes[file.rootId]
    expect(root.note).toEqual({ x: root.x + (W - 160) / 2, y: root.y + H + NOTE_GAP, width: 160, height: 30 })
  })

  it('備註框算進版面：同層節點不重疊，子節點往外推', () => {
    const base = createCanvas('畫布 1', '主題', 0)
    const r = withChildren({ ...base, layout: 'logic' }, base.rootId, 2)
    let canvas = r.file
    const [a, b] = r.ids
    const c = addChild(canvas, a, 0)
    canvas = c.canvas
    const boxes = computeLayout(canvas, withNote(new Set([a])), opts)
    // a 的佔位：寬 160（備註框較寬），高 20 + 4 + 30
    expect(boxes[a].note!.x).toBe(boxes[canvas.rootId].x + W + opts.hGap)
    expect(boxes[a].x).toBe(boxes[a].note!.x + 30)
    expect(boxes[b].y).toBeGreaterThanOrEqual(boxes[a].note!.y + 30 + opts.vGap)
    expect(boxes[c.nodeId!].x).toBe(boxes[a].note!.x + 160 + opts.hGap)
    expect(centerY(boxes[c.nodeId!])).toBe(boxes[a].y + (H + NOTE_GAP + 30) / 2)
  })

  it('左側的節點：備註框較寬時節點仍置中，子節點在備註框左邊', () => {
    let canvas: Canvas = createCanvas('畫布 1', '主題', 0)
    const r = withChildren(canvas, canvas.rootId, 2)
    canvas = r.file
    const left = r.ids[1]
    const c = addChild(canvas, left, 0)
    canvas = c.canvas
    const boxes = computeLayout(canvas, withNote(new Set([left])), opts)
    const note = boxes[left].note!
    expect(note.x + 160).toBe(boxes[canvas.rootId].x - opts.hGap)
    expect(boxes[left].x + W / 2).toBe(note.x + 80)
    expect(boxes[c.nodeId!].x + W).toBe(note.x - opts.hGap)
  })

  it('沒有展開備註時版面和原本相同', () => {
    const base = createCanvas('畫布 1', '主題', 0)
    const { file } = withChildren(base, base.rootId, 3)
    expect(computeLayout(file, withNote(new Set()), opts)).toEqual(computeLayout(file, fixed, opts))
  })
})

describe('節點外的標籤', () => {
  const MARGIN = { top: 10, right: 30, bottom: 6, left: 0 }
  const withMargin = (marked: Set<string>): Measure => (node) =>
    marked.has(node.id) ? { width: W, height: H, margin: MARGIN } : { width: W, height: H }

  it('外距算進版面：子節點往外推，同層節點不重疊', () => {
    const base = createCanvas('畫布 1', '主題', 0)
    const r = withChildren({ ...base, layout: 'logic' }, base.rootId, 2)
    let canvas = r.file
    const [a, b] = r.ids
    const c = addChild(canvas, a, 0)
    canvas = c.canvas
    const boxes = computeLayout(canvas, withMargin(new Set([a])), opts)
    const root = boxes[canvas.rootId]
    expect(boxes[a].x).toBe(root.x + W + opts.hGap + MARGIN.left)
    expect(boxes[c.nodeId!].x).toBe(boxes[a].x + W + MARGIN.right + opts.hGap)
    expect(boxes[b].y).toBeGreaterThanOrEqual(boxes[a].y + H + MARGIN.bottom + opts.vGap)
    expect(boxes[a].width).toBe(W)
  })

  it('有備註框時，備註框在節點外的標籤下方', () => {
    const file = createCanvas('畫布 1', '主題', 0)
    const measure: Measure = () => ({ width: W, height: H, margin: MARGIN, note: { width: 40, height: 30 } })
    const root = computeLayout(file, measure, opts)[file.rootId]
    expect(root.note!.y).toBe(root.y + H + MARGIN.bottom + NOTE_GAP)
  })
})
