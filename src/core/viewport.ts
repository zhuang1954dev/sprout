export interface Viewport {
  x: number
  y: number
  scale: number
}

export interface Point {
  x: number
  y: number
}

export const MIN_SCALE = 0.2
export const MAX_SCALE = 3

export function clampScale(scale: number): number {
  return Math.min(MAX_SCALE, Math.max(MIN_SCALE, scale))
}

export function zoomAt(viewport: Viewport, factor: number, point: Point): Viewport {
  const scale = clampScale(viewport.scale * factor)
  const k = scale / viewport.scale
  return {
    scale,
    x: point.x - (point.x - viewport.x) * k,
    y: point.y - (point.y - viewport.y) * k,
  }
}

function distance([a, b]: [Point, Point]): number {
  return Math.hypot(a.x - b.x, a.y - b.y)
}

function midpoint([a, b]: [Point, Point]): Point {
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
}

export function pinch(start: Viewport, from: [Point, Point], to: [Point, Point]): Viewport {
  const startDistance = distance(from)
  const ratio = startDistance > 0 ? distance(to) / startDistance : 1
  const scale = clampScale(start.scale * ratio)
  const k = scale / start.scale
  const m0 = midpoint(from)
  const m1 = midpoint(to)
  return {
    scale,
    x: m1.x - (m0.x - start.x) * k,
    y: m1.y - (m0.y - start.y) * k,
  }
}

export interface Rect {
  x: number
  y: number
  width: number
  height: number
}

export interface ViewSize {
  width: number
  height: number
}

function shift(start: number, length: number, available: number, margin: number): number {
  if (start < margin) return margin - start
  if (start + length > available - margin) return Math.max(margin - start, available - margin - start - length)
  return 0
}

/** 平移到節點完全在 size 內、距邊緣 margin；top、bottom 為上方、下方被按鈕蓋住的高度 */
export function ensureVisible(viewport: Viewport, box: Rect, size: ViewSize, margin: number, top = 0, bottom = 0): Viewport {
  const left = viewport.x + box.x * viewport.scale
  const boxTop = viewport.y + box.y * viewport.scale
  const dx = shift(left, box.width * viewport.scale, size.width, margin)
  const dy = shift(boxTop - top, box.height * viewport.scale, size.height - top - bottom, margin)
  if (dx === 0 && dy === 0) return viewport
  return { ...viewport, x: viewport.x + dx, y: viewport.y + dy }
}

/** 畫面中心對應的心智圖座標與縮放比例（視窗大小改變時仍能把同一點放回中央） */
export interface ViewCenter {
  center: Point
  scale: number
}

export function viewCenter(viewport: Viewport, size: ViewSize): ViewCenter {
  return {
    center: {
      x: (size.width / 2 - viewport.x) / viewport.scale,
      y: (size.height / 2 - viewport.y) / viewport.scale,
    },
    scale: viewport.scale,
  }
}

/** 把 viewCenter 的結果放回畫面中央 */
export function viewportAt(view: ViewCenter, size: ViewSize): Viewport {
  return {
    x: size.width / 2 - view.center.x * view.scale,
    y: size.height / 2 - view.center.y * view.scale,
    scale: view.scale,
  }
}

/** 以指定縮放比例把節點放到畫面中央 */
export function centerOn(box: Rect, size: ViewSize, scale: number): Viewport {
  const s = clampScale(scale)
  return {
    scale: s,
    x: size.width / 2 - (box.x + box.width / 2) * s,
    y: size.height / 2 - (box.y + box.height / 2) * s,
  }
}

/** 保持縮放比例，把範圍移到畫面中央；top 為上方被按鈕蓋住的高度 */
export function centerAt(viewport: Viewport, box: Rect, size: ViewSize, top = 0): Viewport {
  return {
    scale: viewport.scale,
    x: size.width / 2 - (box.x + box.width / 2) * viewport.scale,
    y: (top + size.height) / 2 - (box.y + box.height / 2) * viewport.scale,
  }
}

/** 聚焦節點時的畫面移動方式：置中、超出畫面才移動（移到剛好看得到）、不移動 */
export type FocusViewMove = 'center' | 'visible' | 'none'

/**
 * 聚焦節點後的畫面位置。指定 scale 時先以節點中心為準縮放（節點在畫面上的位置不變），再依 move 移動：
 * top 為上方被按鈕蓋住的高度，bottom 為下方的，只用在 visible。center 置中；visible 完全在 size 內不動，否則平移到距邊緣 margin 處；none 不平移
 */
export function focusViewport(
  from: Viewport,
  box: Rect,
  size: ViewSize,
  options: { move: FocusViewMove; margin: number; scale?: number; top?: number; bottom?: number },
): Viewport {
  let next = from
  if (options.scale !== undefined) {
    const scale = clampScale(options.scale)
    const cx = box.x + box.width / 2
    const cy = box.y + box.height / 2
    next = {
      scale,
      x: from.x + cx * from.scale - cx * scale,
      y: from.y + cy * from.scale - cy * scale,
    }
  }
  if (options.move === 'center') return centerAt(next, box, size, options.top)
  if (options.move === 'visible') return ensureVisible(next, box, size, options.margin, options.top, options.bottom)
  return next
}

/** 動畫進度 progress（0～1，超出範圍時取端點）對應的畫面位置，先快後慢 */
export function easeViewport(from: Viewport, to: Viewport, progress: number): Viewport {
  const p = Math.min(1, Math.max(0, progress))
  const k = 1 - (1 - p) ** 3
  return {
    x: from.x + (to.x - from.x) * k,
    y: from.y + (to.y - from.y) * k,
    scale: from.scale + (to.scale - from.scale) * k,
  }
}
