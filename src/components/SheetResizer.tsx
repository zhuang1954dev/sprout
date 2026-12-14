import { useRef } from 'react'
import { clampSheetHeight } from './sheetHeightRange'

const KEY_STEP = 16
const DOUBLE_TAP_MS = 300
const TAP_SLOP = 4

function viewportHeight() {
  return window.visualViewport?.height ?? window.innerHeight
}

/** 手機底部面板頂端的把手：拖曳或 ↑／↓ 調整高度，雙擊（點兩下）恢復跟著內容變化；釘選時沒有作用 */
export function SheetResizer({ pinned, onChange }: { pinned: boolean; onChange: (height: number | null) => void }) {
  const drag = useRef<{ y: number; height: number; moved: boolean } | null>(null)
  const lastTap = useRef(0)
  const sheetOf = (el: HTMLElement) => el.parentElement as HTMLElement
  return (
    <div
      role="separator"
      aria-orientation="horizontal"
      aria-label="調整面板高度"
      aria-disabled={pinned}
      title={pinned ? '已釘選高度' : '拖曳調整高度，點兩下恢復'}
      tabIndex={pinned ? -1 : 0}
      className={`group hidden h-5 flex-none touch-none items-center justify-center outline-none mobile:flex ${pinned ? '' : 'cursor-row-resize'}`}
      onMouseDown={(e) => e.preventDefault()}
      onPointerDown={(e) => {
        if (pinned) return
        e.currentTarget.setPointerCapture(e.pointerId)
        drag.current = { y: e.clientY, height: sheetOf(e.currentTarget).clientHeight, moved: false }
      }}
      onPointerMove={(e) => {
        const start = drag.current
        if (!start) return
        const delta = start.y - e.clientY
        if (!start.moved && Math.abs(delta) < TAP_SLOP) return
        start.moved = true
        onChange(clampSheetHeight(start.height + delta, viewportHeight()))
      }}
      onPointerUp={(e) => {
        const start = drag.current
        drag.current = null
        if (!start || start.moved) return
        if (e.timeStamp - lastTap.current < DOUBLE_TAP_MS) {
          lastTap.current = 0
          onChange(null)
        } else {
          lastTap.current = e.timeStamp
        }
      }}
      onPointerCancel={() => (drag.current = null)}
      onKeyDown={(e) => {
        const step = e.key === 'ArrowUp' ? KEY_STEP : e.key === 'ArrowDown' ? -KEY_STEP : 0
        if (!step || pinned) return
        e.preventDefault()
        e.stopPropagation()
        onChange(clampSheetHeight(sheetOf(e.currentTarget).clientHeight + step, viewportHeight()))
      }}
    >
      <span
        className={`block h-1 w-9 rounded-xs ${
          pinned ? 'bg-line' : 'bg-faint group-hover:bg-accent group-focus-visible:bg-accent group-active:bg-accent'
        }`}
      />
    </div>
  )
}
