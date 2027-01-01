import type { BesideSide } from './editWay'
import type { Size } from './layout'
import type { Rect, Viewport } from './viewport'

/** 節點旁邊的編輯面板的預設大小 */
export const BESIDE_PANEL_DEFAULT: Record<BesideSide, Size> = {
  nodeRight: { width: 520, height: 330 },
  nodeBelow: { width: 600, height: 290 },
}
/** 面板與節點的距離（螢幕座標，不隨畫布縮放） */
const GAP = 16
/** 面板與畫布邊緣的間距；下方另外留給縮放按鈕與輸入框 */
const MARGIN = 12
const BOTTOM_RESERVE = 56

/** 節點旁邊的面板可以放的範圍；top 為上方固定按鈕蓋住的高度 */
export function besideAreaOf(canvas: Size, top: number): Rect {
  return { x: MARGIN, y: top, width: canvas.width - MARGIN * 2, height: Math.max(0, canvas.height - BOTTOM_RESERVE - MARGIN - top) }
}

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(value, max))

const fitSize = (size: Size, area: Rect): Size => ({ width: Math.min(size.width, area.width), height: Math.min(size.height, area.height) })

/** 緊接在 anchor 右邊（上緣對齊）或下方（左緣對齊）的位置 */
function nextTo(anchor: Rect, side: BesideSide) {
  return side === 'nodeRight' ? { x: anchor.x + anchor.width + GAP, y: anchor.y } : { x: anchor.x, y: anchor.y + anchor.height + GAP }
}

/** 編輯面板的範圍：在 anchor（節點或標籤，螢幕座標）旁邊，整個面板留在 area 內 */
export function besidePanelRect(anchor: Rect, side: BesideSide, size: Size, area: Rect): Rect {
  const { width, height } = fitSize(size, area)
  const at = nextTo(anchor, side)
  return { x: clamp(at.x, area.x, area.x + area.width - width), y: clamp(at.y, area.y, area.y + area.height - height), width, height }
}

/** 一個方向要移動的距離：超出範圍才移動；放不下時以起點（節點）為準 */
function shift(start: number, length: number, from: number, available: number): number {
  if (start < from) return from - start
  const over = start + length - (from + available)
  return over > 0 ? -Math.min(over, start - from) : 0
}

/**
 * 平移畫布，直到節點和面板都在 area 內，不改變縮放；box 為畫布座標。
 * barHeight 為節點上方動作列的高度，放得下時一起留出來
 */
export function showBesidePanel(viewport: Viewport, box: Rect, side: BesideSide, size: Size, area: Rect, barHeight = 0): Viewport {
  const { scale } = viewport
  const anchor = { x: viewport.x + box.x * scale, y: viewport.y + box.y * scale, width: box.width * scale, height: box.height * scale }
  const panel = { ...nextTo(anchor, side), ...fitSize(size, area) }
  const width = Math.max(anchor.x + anchor.width, panel.x + panel.width) - anchor.x
  const height = Math.max(anchor.y + anchor.height, panel.y + panel.height) - anchor.y
  const top = height + barHeight <= area.height ? barHeight : 0
  const dx = shift(anchor.x, width, area.x, area.width)
  const dy = shift(anchor.y, height, area.y + top, area.height - top)
  return dx === 0 && dy === 0 ? viewport : { ...viewport, x: viewport.x + dx, y: viewport.y + dy }
}
