import type { Point, Rect } from './viewport'

interface PlaceInput {
  /** 面板要放在它旁邊的項目 */
  anchor: Rect
  /** 要避開的範圍（例如子節點） */
  avoid: readonly Rect[]
  /** 有其他位置可以放時才避開的範圍（例如其他節點） */
  others?: readonly Rect[]
  /** 面板的大小 */
  size: { width: number; height: number }
  /** 面板可以放的範圍 */
  area: Rect
  gap: number
  /** 優先放在哪一側、下方或上方 */
  prefer: 'left' | 'right' | 'below' | 'above'
  /** 和項目對齊的位置：起點（預設）或中間 */
  align?: 'start' | 'center'
}

/** 蓋住的面積加權：項目本身最不能蓋住，其次是要避開的範圍 */
const WEIGHTS = { anchor: 10000, avoid: 100, others: 1 }

function boundsOf(rects: readonly Rect[]): Rect {
  const x = Math.min(...rects.map((r) => r.x))
  const y = Math.min(...rects.map((r) => r.y))
  return {
    x,
    y,
    width: Math.max(...rects.map((r) => r.x + r.width)) - x,
    height: Math.max(...rects.map((r) => r.y + r.height)) - y,
  }
}

function overlap(a: Rect, b: Rect): number {
  const width = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x)
  const height = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y)
  return width > 0 && height > 0 ? width * height : 0
}

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(value, max))

/** 面板放在項目旁邊的位置（左上角）：依序試旁邊、下方、上方（prefer 為 below、above 時先試下方與上方），選不超出範圍又蓋住最少的 */
export function placeBeside({ anchor, avoid, others = [], size, area, gap, prefer, align = 'start' }: PlaceInput): Point {
  const all = boundsOf([anchor, ...avoid])
  const centered = align === 'center'
  const x = centered ? anchor.x + (anchor.width - size.width) / 2 : anchor.x
  const y = centered ? anchor.y + (anchor.height - size.height) / 2 : anchor.y
  const right = (r: Rect): Point => ({ x: r.x + r.width + gap, y })
  const left = (r: Rect): Point => ({ x: r.x - gap - size.width, y })
  const below = (r: Rect): Point => ({ x, y: r.y + r.height + gap })
  const above = (r: Rect): Point => ({ x, y: r.y - gap - size.height })
  const sides = prefer === 'left' ? [left, right] : [right, left]
  const beside = [...sides.map((side) => side(all)), ...sides.map((side) => side(anchor))]
  const stacked =
    prefer === 'above' ? [above(anchor), below(anchor), above(all), below(all)] : [below(all), above(all), below(anchor), above(anchor)]
  const candidates = prefer === 'below' || prefer === 'above' ? [...stacked, ...beside] : [...beside, ...stacked]

  let best: { at: Point; cost: number } | undefined
  for (const point of candidates) {
    const at = {
      x: clamp(point.x, area.x, area.x + area.width - size.width),
      y: clamp(point.y, area.y, area.y + area.height - size.height),
    }
    const panel = { ...at, ...size }
    const covered = (rects: readonly Rect[]) => rects.reduce((sum, rect) => sum + overlap(panel, rect), 0)
    const cost = covered([anchor]) * WEIGHTS.anchor + covered(avoid) * WEIGHTS.avoid + covered(others) * WEIGHTS.others
    if (!best || cost < best.cost) best = { at, cost }
  }
  return best!.at
}
