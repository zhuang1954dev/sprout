import type { Canvas, MindNode } from './model'
import type { Margin } from './tagLayout'

export type Side = 'root' | 'left' | 'right'

export interface Size {
  width: number
  height: number
}

export interface Rect extends Size {
  x: number
  y: number
}

export interface NodeBox extends Rect {
  side: Side
}

/** 節點大小（含節點內的標籤與展開的備註框）；margin 為節點外的標籤超出節點框的距離，沒有時省略 */
export interface NodeSize extends Size {
  margin?: Margin
}

const NO_MARGIN: Margin = { top: 0, right: 0, bottom: 0, left: 0 }

/** 關聯線標籤與下方備註框的間距 */
export const NOTE_GAP = 4

export interface LayoutOptions {
  hGap: number
  vGap: number
}

export type Measure = (node: MindNode) => NodeSize

export const DEFAULT_OPTIONS: LayoutOptions = { hGap: 40, vGap: 12 }

export function computeLayout(
  canvas: Canvas,
  measure: Measure,
  options: Partial<LayoutOptions> = {},
): Record<string, NodeBox> {
  const { hGap, vGap } = { ...DEFAULT_OPTIONS, ...options }
  const sizes = new Map<string, NodeSize>()
  const heights = new Map<string, number>()
  const boxes: Record<string, NodeBox> = {}

  const visibleChildren = (id: string): string[] => {
    const node = canvas.nodes[id]
    return node.collapsed ? [] : node.children
  }

  const sizeOf = (id: string): NodeSize => {
    let size = sizes.get(id)
    if (!size) {
      size = measure(canvas.nodes[id])
      sizes.set(id, size)
    }
    return size
  }

  /** 節點加上節點外的標籤佔的空間 */
  const slotOf = (id: string): Size => {
    const { width, height, margin = NO_MARGIN } = sizeOf(id)
    return { width: margin.left + width + margin.right, height: margin.top + height + margin.bottom }
  }

  /** 節點放在佔位中，左上留出節點外的標籤 */
  const place = (id: string, side: Side, slotX: number, slotY: number): NodeBox => {
    const { width, height, margin = NO_MARGIN } = sizeOf(id)
    return { x: slotX + margin.left, y: slotY + margin.top, width, height, side }
  }

  const groupHeight = (ids: string[]): number =>
    ids.reduce((sum, id) => sum + heights.get(id)!, 0) + vGap * Math.max(0, ids.length - 1)

  const rootId = canvas.rootId
  const kids = new Map<string, string[]>()
  const order = [rootId]
  const seen = new Set(order)
  for (let i = 0; i < order.length; i++) {
    const list: string[] = []
    for (const id of visibleChildren(order[i])) {
      if (seen.has(id)) continue
      seen.add(id)
      list.push(id)
    }
    kids.set(order[i], list)
    order.push(...list)
  }
  for (let i = order.length - 1; i >= 0; i--) {
    const id = order[i]
    heights.set(id, Math.max(slotOf(id).height, groupHeight(kids.get(id)!)))
  }

  const pending: { id: string; side: 'left' | 'right'; anchorX: number; centerY: number }[] = []
  // anchorX: left edge for the right side, right edge for the left side
  const pushGroup = (ids: string[], side: 'left' | 'right', anchorX: number, centerY: number) => {
    let top = centerY - groupHeight(ids) / 2
    const group = ids.map((id) => {
      const height = heights.get(id)!
      const placement = { id, side, anchorX, centerY: top + height / 2 }
      top += height + vGap
      return placement
    })
    for (let i = group.length - 1; i >= 0; i--) pending.push(group[i])
  }

  const root = slotOf(rootId)
  boxes[rootId] = place(rootId, 'root', -root.width / 2, -root.height / 2)

  const children = kids.get(rootId)!
  const rightCount = canvas.layout === 'mindmap' ? Math.ceil(children.length / 2) : children.length
  pushGroup(children.slice(rightCount), 'left', -root.width / 2 - hGap, 0)
  pushGroup(children.slice(0, rightCount), 'right', root.width / 2 + hGap, 0)
  while (pending.length > 0) {
    const { id, side, anchorX, centerY } = pending.pop()!
    const { width, height } = slotOf(id)
    const x = side === 'right' ? anchorX : anchorX - width
    boxes[id] = place(id, side, x, centerY - height / 2)
    pushGroup(kids.get(id)!, side, side === 'right' ? x + width + hGap : x - hGap, centerY)
  }

  return boxes
}
