import { useState } from 'react'
import type { RefObject } from 'react'
import { clampDockSize } from './dockLayout'
import type { DockSide } from './dockLayout'
import { escapeEditing, inputEditor } from './editorBridge'

const KEY_STEP = 16

const LABELS: Record<DockSide, string> = { right: '調整右側面板寬度', left: '調整編輯面板寬度', bottom: '調整編輯面板高度' }
/** 讓面板變大、變小的方向鍵 */
const KEYS: Record<DockSide, [string, string]> = {
  right: ['ArrowLeft', 'ArrowRight'],
  left: ['ArrowRight', 'ArrowLeft'],
  bottom: ['ArrowUp', 'ArrowDown'],
}
const PLACEMENT: Record<DockSide, string> = {
  right: 'col-start-[canvas-end] [grid-row:canvas] -ml-1 mt-18.5 mb-4 w-2 cursor-col-resize',
  left: 'col-start-[canvas-start] row-span-full -ml-1 mt-18.5 mb-4 w-2 cursor-col-resize',
  bottom: '[grid-column:edit] row-start-[canvas-end] mx-4 -mt-1 h-2 cursor-row-resize',
}

/** 面板與畫布之間的分隔線（桌面）：拖曳或方向鍵調整大小，雙擊恢復預設 */
export function DockResizer({ side, canvas, onChange }: { side: DockSide; canvas: RefObject<HTMLElement | null>; onChange: (size: number | null) => void }) {
  const [drag, setDrag] = useState<{ x: number; y: number; size: number } | null>(null)
  const vertical = side !== 'bottom'

  /** 目前面板與畫布的大小 */
  const measure = () => {
    const inner = canvas.current!.getBoundingClientRect()
    const area = canvas.current!.parentElement!
    const outer = area.getBoundingClientRect()
    const { paddingLeft, paddingRight, paddingBottom } = getComputedStyle(area)
    const size =
      side === 'right'
        ? outer.right - parseFloat(paddingRight) - inner.right
        : side === 'left'
          ? inner.left - outer.left - parseFloat(paddingLeft)
          : outer.bottom - parseFloat(paddingBottom) - inner.bottom
    return { size, canvas: vertical ? inner.width : inner.height }
  }
  const resize = (size: number) => {
    const now = measure()
    onChange(clampDockSize(side, size, now.size, now.canvas))
  }

  return (
    <div
      role="separator"
      aria-orientation={vertical ? 'vertical' : 'horizontal'}
      aria-label={LABELS[side]}
      title={`拖曳調整${vertical ? '寬度' : '高度'}，雙擊恢復預設`}
      tabIndex={0}
      data-dock-resizer
      className={`${PLACEMENT[side]} z-10 touch-none outline-none hover:bg-accent/30 focus-visible:bg-accent/30 mobile:hidden`}
      onMouseDown={(e) => e.preventDefault()}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId)
        setDrag({ x: e.clientX, y: e.clientY, size: measure().size })
      }}
      onPointerMove={(e) => {
        if (!drag) return
        const moved = side === 'right' ? drag.x - e.clientX : side === 'left' ? e.clientX - drag.x : drag.y - e.clientY
        resize(drag.size + moved)
      }}
      onPointerUp={() => setDrag(null)}
      onPointerCancel={() => setDrag(null)}
      onDoubleClick={() => onChange(null)}
      onKeyDown={(e) => {
        if (e.key === 'Escape' && inputEditor()) {
          // 只結束編輯，不讓其他面板也收到 Esc
          e.preventDefault()
          e.stopPropagation()
          escapeEditing()
          return
        }
        const [grow, shrink] = KEYS[side]
        const step = e.key === grow ? KEY_STEP : e.key === shrink ? -KEY_STEP : 0
        if (!step) return
        e.preventDefault()
        resize(measure().size + step)
      }}
    />
  )
}
