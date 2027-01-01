import type { BesideSide, PanelPosition } from '../core/editWay'

/** 可以固定面板的邊緣 */
export type DockSide = Exclude<PanelPosition, 'floating' | BesideSide>

const MIN_SIZE: Record<DockSide, number> = { right: 320, left: 320, bottom: 240 }
const DEFAULT_SIZE: Record<DockSide, number> = { right: 440, left: 440, bottom: 320 }
const CANVAS_MIN: Record<DockSide, number> = { right: 400, left: 400, bottom: 200 }

/** 拖曳後的面板大小：不小於最小值，也不讓畫布小於保留的範圍；current、canvas 為目前面板與畫布的大小 */
export function clampDockSize(side: DockSide, size: number, current: number, canvas: number) {
  return Math.max(MIN_SIZE[side], Math.min(size, current + canvas - CANVAS_MIN[side]))
}

/** 面板與畫面邊緣的距離 */
const EDGE = 16
/** 面板上下並列時的間距，以及面板上方留給固定按鈕的高度（和 App 的外距相同） */
const STACK_GAP = 12
const TOP_RESERVE = 74

interface LayoutInput {
  /** 編輯面板的位置；沒有編輯時為 null */
  edit: DockSide | null
  /** 右側欄有其他面板（樣式、標籤、備註） */
  side: boolean
  /** 使用者調整過的大小；null 為預設 */
  sizes: Record<DockSide, number | null>
}

/** 桌面的格線（面板與畫面邊緣的距離為內距，畫布上方與下方到底）：畫布 canvas、編輯面板 edit、右側欄其他面板 side */
export function dockLayout({ edit, side, sizes }: LayoutInput) {
  const sizeOf = (dock: DockSide) => `${sizes[dock] ?? DEFAULT_SIZE[dock]}px`
  const track = (dock: DockSide, size: string, reserved: string) =>
    `clamp(${MIN_SIZE[dock]}px, ${size}, 100% - ${CANVAS_MIN[dock]}px${reserved})`
  const hasRight = side || edit === 'right'
  // 左右都有面板時，右側欄先留下左側的最小寬度
  const right = hasRight
    ? track('right', sizeOf('right'), edit === 'left' ? ` - ${MIN_SIZE.left}px` : '')
    : null
  const left = edit === 'left' ? track('left', sizeOf('left'), right ? ` - ${right}` : '') : null
  const canvas = 'minmax(0, 1fr)'
  // 視窗放不下最小寬度時，面板縮小而不超出畫面
  const columns = [left && `minmax(0, ${left})`, canvas, right && `minmax(0, ${right})`].filter(Boolean).join(' ')

  const padding = { paddingLeft: left ? EDGE : 0, paddingRight: right ? EDGE : 0 }

  if (edit === 'bottom') {
    return {
      ...padding,
      paddingBottom: EDGE,
      gridTemplateColumns: columns,
      gridTemplateRows: `${canvas} ${track('bottom', sizeOf('bottom'), '')}`,
      gridTemplateAreas: side ? '"canvas side" "edit edit"' : '"canvas" "edit"',
    }
  }
  const stacked = edit === 'right' && side
  const row = [left && 'edit', 'canvas', right && (edit === 'right' ? 'edit' : 'side')].filter(Boolean).join(' ')
  return {
    ...padding,
    gridTemplateColumns: columns,
    // 上面的面板多留了固定按鈕的高度，補回後兩個面板一樣高
    gridTemplateRows: stacked ? `minmax(0, calc(50% + ${(TOP_RESERVE - STACK_GAP - EDGE) / 2}px)) ${canvas}` : canvas,
    gridTemplateAreas: stacked ? '"canvas edit" "canvas side"' : `"${row}"`,
  }
}
