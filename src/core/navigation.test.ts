import { describe, expect, it } from 'vitest'
import { computeLayout } from './layout'
import type { Canvas } from './model'
import { findNeighbor, flattenNodes, siblingNeighbor, siblingRange } from './navigation'
import { addChild, createCanvas, setCollapsed } from './operations'

const measure = () => ({ width: 100, height: 20 })

// 心智圖：r1、r2 在右邊，l1 在左邊；r1 有子節點 r1a、r1b，l1 有子節點 l1a
function setup() {
  let file: Canvas = createCanvas('畫布 1', '主題', 0)
  const add = (parent: string) => {
    const r = addChild(file, parent, 0)
    file = r.canvas
    return r.nodeId!
  }
  const root = file.rootId
  const r1 = add(root)
  const r2 = add(root)
  const l1 = add(root)
  const r1a = add(r1)
  const r1b = add(r1)
  const l1a = add(l1)
  return { file, root, r1, r2, l1, r1a, r1b, l1a }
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

describe('findNeighbor', () => {
  it('根節點：右鍵到右邊第一個子節點，左鍵到左邊第一個子節點', () => {
    const { file, root, r1, l1 } = setup()
    const boxes = computeLayout(file, measure)
    expect(findNeighbor(file, boxes, root, 'right')).toBe(r1)
    expect(findNeighbor(file, boxes, root, 'left')).toBe(l1)
    expect(findNeighbor(file, boxes, root, 'up')).toBeNull()
  })

  it('右邊節點：右鍵到子節點，左鍵到父節點', () => {
    const { file, root, r1, r1a } = setup()
    const boxes = computeLayout(file, measure)
    expect(findNeighbor(file, boxes, r1, 'right')).toBe(r1a)
    expect(findNeighbor(file, boxes, r1, 'left')).toBe(root)
    expect(findNeighbor(file, boxes, r1a, 'right')).toBeNull()
  })

  it('左邊節點：左鍵到子節點，右鍵到父節點', () => {
    const { file, root, l1, l1a } = setup()
    const boxes = computeLayout(file, measure)
    expect(findNeighbor(file, boxes, l1, 'left')).toBe(l1a)
    expect(findNeighbor(file, boxes, l1, 'right')).toBe(root)
    expect(findNeighbor(file, boxes, l1a, 'right')).toBe(l1)
  })

  it('上下鍵在同一邊的同層節點間移動', () => {
    const { file, r1, r2, l1, r1a, r1b } = setup()
    const boxes = computeLayout(file, measure)
    expect(findNeighbor(file, boxes, r1, 'down')).toBe(r2)
    expect(findNeighbor(file, boxes, r2, 'up')).toBe(r1)
    expect(findNeighbor(file, boxes, r2, 'down')).toBeNull()
    expect(findNeighbor(file, boxes, l1, 'up')).toBeNull()
    expect(findNeighbor(file, boxes, r1a, 'down')).toBe(r1b)
  })

  it('同層盡頭時移到相鄰分支深度最接近的節點', () => {
    const { file, r2, l1, r1a, r1b } = setup()
    const boxes = computeLayout(file, measure)
    // r1 的最後一個子節點往下：r2 沒有子節點，移到 r2
    expect(findNeighbor(file, boxes, r1b, 'down')).toBe(r2)
    // r1 的第一個子節點往上：上方沒有分支
    expect(findNeighbor(file, boxes, r1a, 'up')).toBeNull()
    // 左邊不跨到右邊
    expect(findNeighbor(file, boxes, l1, 'down')).toBeNull()
  })

  it('A 的最後一個子節點往下移到 B 的第一個子節點，往上移到上方分支的最後一個', () => {
    const { file: base, r2, r1b } = setup()
    const a = addChild(base, r2, 0)
    const b = addChild(a.canvas, r2, 0)
    const deep = addChild(b.canvas, r1b, 0)
    const file = deep.canvas
    const boxes = computeLayout(file, measure)
    expect(findNeighbor(file, boxes, r1b, 'down')).toBe(a.nodeId)
    expect(findNeighbor(file, boxes, a.nodeId!, 'up')).toBe(r1b)
    // 更深一層：r1b 的子節點往下，r2 的子節點沒有子節點，停在 r2 的第一個子節點
    expect(findNeighbor(file, boxes, deep.nodeId!, 'down')).toBe(a.nodeId)
  })

  it('收合的分支不進入子節點', () => {
    const { file: base, r1, r2, r1b } = setup()
    const a = addChild(base, r2, 0)
    const collapsed = setCollapsed(a.canvas, r2, true, 0)
    const boxes = computeLayout(collapsed, measure)
    expect(findNeighbor(collapsed, boxes, r1b, 'down')).toBe(r2)
    expect(findNeighbor(collapsed, boxes, r2, 'up')).toBe(r1)
  })

  it('收合的節點不進入子節點', () => {
    const { file, r1 } = setup()
    const collapsed = setCollapsed(file, r1, true, 0)
    const boxes = computeLayout(collapsed, measure)
    expect(findNeighbor(collapsed, boxes, r1, 'right')).toBeNull()
  })

  it('節點不存在時回傳 null', () => {
    const { file } = setup()
    const boxes = computeLayout(file, measure)
    expect(findNeighbor(file, boxes, 'missing', 'up')).toBeNull()
  })
})

describe('siblingNeighbor', () => {
  it('同一個父節點、同一邊的上一個／下一個；盡頭與根節點為 null', () => {
    const { file, root, r1, r2, l1, r1a, r1b } = setup()
    const boxes = computeLayout(file, measure)
    expect(siblingNeighbor(file, boxes, r1, 'down')).toBe(r2)
    expect(siblingNeighbor(file, boxes, r2, 'up')).toBe(r1)
    expect(siblingNeighbor(file, boxes, r1b, 'down')).toBeNull()
    expect(siblingNeighbor(file, boxes, l1, 'up')).toBeNull()
    expect(siblingNeighbor(file, boxes, r1a, 'up')).toBeNull()
    expect(siblingNeighbor(file, boxes, root, 'down')).toBeNull()
  })
})

describe('siblingRange', () => {
  it('同層兩節點之間的全部節點，依畫面順序', () => {
    const base = setup()
    const c = addChild(base.file, base.r1, 0)
    const boxes = computeLayout(c.canvas, measure)
    expect(siblingRange(c.canvas, boxes, c.nodeId!, base.r1a)).toEqual([base.r1a, base.r1b, c.nodeId])
    expect(siblingRange(c.canvas, boxes, base.r1b, base.r1b)).toEqual([base.r1b])
  })

  it('不同父節點、不同邊或根節點時為 null', () => {
    const { file, root, r1, l1, r1a, l1a } = setup()
    const boxes = computeLayout(file, measure)
    expect(siblingRange(file, boxes, r1a, l1a)).toBeNull()
    expect(siblingRange(file, boxes, r1, l1)).toBeNull()
    expect(siblingRange(file, boxes, root, r1)).toBeNull()
  })
})

describe('flattenNodes', () => {
  it('依樹狀順序展開，附深度', () => {
    const { file, root, r1, r2, l1, r1a, r1b, l1a } = setup()
    expect(flattenNodes(file).map(({ node, depth }) => [node.id, depth])).toEqual([
      [root, 0],
      [r1, 1],
      [r1a, 2],
      [r1b, 2],
      [r2, 1],
      [l1, 1],
      [l1a, 2],
    ])
  })

  it('10000 層單線節點鏈也能展開（#140）', () => {
    const file = createCanvas('畫布 1', '主題', 0)
    let parent = file.nodes[file.rootId]
    for (let i = 1; i < 10000; i++) {
      const child = { ...parent, id: `n${i}`, parentId: parent.id, children: [] }
      parent.children = [child.id]
      file.nodes[child.id] = child
      parent = child
    }
    const list = flattenNodes(file)
    expect(list).toHaveLength(10000)
    expect(list[9999]).toEqual({ node: file.nodes.n9999, depth: 9999 })
  })
})

describe('循環資料（#140）', () => {
  it('展開節點時每個節點只走一次', () => {
    expect(flattenNodes(cyclic()).map((item) => item.depth)).toEqual([0, 1, 2])
  })
})
