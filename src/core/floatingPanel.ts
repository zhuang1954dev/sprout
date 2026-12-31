import type { Rect, Size } from './layout'
import type { Point } from './viewport'

/** 浮動面板的最小與預設大小 */
export const FLOATING_MIN: Size = { width: 320, height: 240 }
export const FLOATING_DEFAULT: Size = { width: 440, height: 480 }

/** 第一次浮動時，面板與畫布右上角的距離 */
const DEFAULT_MARGIN = 16
/** 第一次浮動時上方留給固定按鈕的高度 */
const DEFAULT_TOP = 74
/** 指標離邊緣多近時停靠 */
const DOCK_DISTANCE = 48

/** 可以停靠的邊緣 */
export type DockEdge = 'right' | 'left' | 'bottom'

/** 拖曳的邊；同時有水平與垂直時為角落 */
export interface ResizeHandle {
  x?: 'left' | 'right'
  y?: 'top' | 'bottom'
}

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(value, max))

/** 讓整個面板留在視窗內：先移回，放不下時再縮小 */
export function fitRect(rect: Rect, view: Size): Rect {
  const width = Math.min(rect.width, view.width)
  const height = Math.min(rect.height, view.height)
  return { x: clamp(rect.x, 0, view.width - width), y: clamp(rect.y, 0, view.height - height), width, height }
}

/** 拖曳一邊：另一邊不動，不小於 min、不超出視窗；回傳新的起點與長度 */
function resizeAxis(start: number, length: number, delta: number, side: 'start' | 'end' | undefined, min: number, view: number): [number, number] {
  if (!side) return [start, length]
  // 視窗放不下最小值時，維持目前的大小
  const least = Math.min(min, length)
  if (side === 'end') return [start, clamp(length + delta, least, view - start)]
  const next = clamp(start + delta, 0, start + length - least)
  return [next, start + length - next]
}

/** 從四邊或四角調整大小；rect 為開始拖曳時的範圍（已在視窗內），delta 為移動的距離 */
export function resizeRect(rect: Rect, handle: ResizeHandle, delta: Point, view: Size): Rect {
  const xSide = handle.x && (handle.x === 'left' ? 'start' : 'end')
  const ySide = handle.y && (handle.y === 'top' ? 'start' : 'end')
  const [x, width] = resizeAxis(rect.x, rect.width, delta.x, xSide, FLOATING_MIN.width, view.width)
  const [y, height] = resizeAxis(rect.y, rect.height, delta.y, ySide, FLOATING_MIN.height, view.height)
  return { x, y, width, height }
}

/** 第一次浮動時的位置：畫布右上角 */
export function defaultFloatingRect(canvas: Rect, view: Size): Rect {
  const { width, height } = FLOATING_DEFAULT
  return fitRect({ x: canvas.x + canvas.width - width - DEFAULT_MARGIN, y: canvas.y + DEFAULT_TOP, width, height }, view)
}

/** 拖曳標題列時指標靠近的邊緣（area 為畫布與面板所在的區域）；不停靠時為 null。同時靠近兩邊時取較近的 */
export function dockEdgeAt(point: Point, area: Rect): DockEdge | null {
  const distances: [DockEdge, number][] = [
    ['right', area.x + area.width - point.x],
    ['left', point.x - area.x],
    ['bottom', area.y + area.height - point.y],
  ]
  const [edge, distance] = distances.reduce((near, next) => (next[1] < near[1] ? next : near))
  return distance <= DOCK_DISTANCE ? edge : null
}
