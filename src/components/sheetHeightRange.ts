const MIN_RATIO = 0.25
const MIN_HEIGHT = 120
const MAX_RATIO = 0.85

/** 手機底部面板高度：可見高度的 25%（不少於 120px）～85%；可見高度太矮時以最小值為準 */
export function clampSheetHeight(height: number, viewport: number) {
  const min = Math.max(viewport * MIN_RATIO, MIN_HEIGHT)
  const max = viewport * MAX_RATIO
  return Math.max(min, Math.min(height, max))
}
