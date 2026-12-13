import type { NodeBox } from './layout'
import type { Canvas, MindNode } from './model'

export type Direction = 'up' | 'down' | 'left' | 'right'

export function findNeighbor(
  canvas: Canvas,
  boxes: Record<string, NodeBox>,
  id: string,
  direction: Direction,
): string | null {
  const node = canvas.nodes[id]
  const box = boxes[id]
  if (!node || !box) return null

  const visibleChildren = (side: NodeBox['side']) =>
    node.children.filter((child) => boxes[child]?.side === side)

  if (direction === 'left' || direction === 'right') {
    if (box.side === 'root') return visibleChildren(direction)[0] ?? null
    const outward = box.side === direction
    if (outward) return visibleChildren(box.side)[0] ?? null
    return node.parentId
  }

  if (node.parentId === null) return null
  const step = direction === 'up' ? -1 : 1
  const sameSide = (ids: string[]) => ids.filter((child) => boxes[child]?.side === box.side)
  const seen = new Set<string>()
  let current = node
  let depth = 0
  while (current.parentId !== null && !seen.has(current.id)) {
    seen.add(current.id)
    const parent = canvas.nodes[current.parentId]
    if (!parent) return null
    const siblings = sameSide(parent.children)
    const neighbor = siblings[siblings.indexOf(current.id) + step]
    if (neighbor) return descend(canvas, boxes, neighbor, depth, direction)
    current = parent
    depth++
  }
  return null
}

/** 同一個父節點、同一邊的上一個／下一個節點 */
export function siblingNeighbor(
  canvas: Canvas,
  boxes: Record<string, NodeBox>,
  id: string,
  direction: 'up' | 'down',
): string | null {
  const node = canvas.nodes[id]
  const side = boxes[id]?.side
  if (!node || node.parentId === null || !side) return null
  const siblings = canvas.nodes[node.parentId].children.filter((child) => boxes[child]?.side === side)
  return siblings[siblings.indexOf(id) + (direction === 'up' ? -1 : 1)] ?? null
}

/** 同一個父節點、同一邊的兩個節點之間（含兩端）的全部節點，依畫面順序；不同層時為 null */
export function siblingRange(canvas: Canvas, boxes: Record<string, NodeBox>, from: string, to: string): string[] | null {
  const a = canvas.nodes[from]
  const b = canvas.nodes[to]
  const side = boxes[from]?.side
  if (!a || !b || a.parentId === null || a.parentId !== b.parentId || !side || boxes[to]?.side !== side) return null
  const siblings = canvas.nodes[a.parentId].children.filter((child) => boxes[child]?.side === side)
  const [start, end] = [siblings.indexOf(from), siblings.indexOf(to)].sort((x, y) => x - y)
  return siblings.slice(start, end + 1)
}

/** 從相鄰分支往下走 depth 層，往下鍵取第一個子節點、往上鍵取最後一個；沒有子節點就停在該層 */
function descend(
  canvas: Canvas,
  boxes: Record<string, NodeBox>,
  id: string,
  depth: number,
  direction: 'up' | 'down',
): string {
  let current = id
  for (let i = 0; i < depth; i++) {
    const children = canvas.nodes[current]?.children.filter((child) => boxes[child]) ?? []
    const next = direction === 'down' ? children[0] : children[children.length - 1]
    if (!next) break
    current = next
  }
  return current
}

/** 畫布的節點依樹狀順序展開，附深度 */
export function flattenNodes(canvas: Canvas): { node: MindNode; depth: number }[] {
  const result: { node: MindNode; depth: number }[] = []
  const seen = new Set<string>()
  const stack = [{ id: canvas.rootId, depth: 0 }]
  while (stack.length > 0) {
    const { id, depth } = stack.pop()!
    if (seen.has(id)) continue
    seen.add(id)
    const node = canvas.nodes[id]
    result.push({ node, depth })
    for (let i = node.children.length - 1; i >= 0; i--) stack.push({ id: node.children[i], depth: depth + 1 })
  }
  return result
}
