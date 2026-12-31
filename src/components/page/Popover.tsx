import { useLayoutEffect, useRef, useState } from 'react'
import type { CSSProperties, ReactNode, RefObject } from 'react'
import { ActionButton } from './ActionButton'
import { NO_SHORTCUTS, useOverlay } from './overlays'

interface Props {
  label: string
  /** 按下的按鈕：電腦在它旁邊展開，placement 放不下時改放另一邊 */
  anchor: RefObject<HTMLElement | null>
  placement: 'above' | 'below'
  onClose: () => void
  /** 手機底部面板的標題列；省略時由 children 自己提供 */
  sheetTitle?: string
  className?: string
  /** 內容為選項清單：四周留白，可以用鍵盤選擇 */
  list?: boolean
  /** 與按鈕的距離 */
  gap?: number
  /** 按鈕所在的一整列：左右對齊按鈕，上下避開整列 */
  bar?: RefObject<HTMLElement | null>
  children: ReactNode
}

const GAP = 16
const MARGIN = 8

/** 展開的小視窗：電腦在按鈕旁邊、手機從底部展開；點其他地方或按 Esc 關閉 */
export function Popover({ label, anchor, placement, onClose, sheetTitle, className = '', list, gap = GAP, bar, children }: Props) {
  const panel = useRef<HTMLDivElement>(null)
  const [position, setPosition] = useState<CSSProperties>({ visibility: 'hidden' })
  useOverlay({ close: onClose, shortcuts: NO_SHORTCUTS, menu: list ? panel : undefined })

  useLayoutEffect(() => {
    const place = () => {
      if (!anchor.current || !panel.current) return
      const { left: start } = anchor.current.getBoundingClientRect()
      const rect = (bar?.current ?? anchor.current).getBoundingClientRect()
      const need = panel.current.scrollHeight
      const room = { above: rect.top - gap - MARGIN, below: window.innerHeight - rect.bottom - gap - MARGIN }
      const other = placement === 'above' ? 'below' : 'above'
      const side = need > room[placement] && room[other] > room[placement] ? other : placement
      const left = Math.max(MARGIN, Math.min(start - MARGIN, window.innerWidth - panel.current.offsetWidth - MARGIN))
      setPosition(
        side === 'above'
          ? { left, bottom: window.innerHeight - rect.top + gap, maxHeight: room.above }
          : { left, top: rect.bottom + gap, maxHeight: room.below },
      )
    }
    place()
    window.addEventListener('resize', place)
    return () => window.removeEventListener('resize', place)
  }, [anchor, bar, placement, gap])

  return (
    <>
      <div className="fixed inset-0 z-10 mobile:bg-backdrop" onClick={onClose} />
      <div
        ref={panel}
        role="dialog"
        aria-label={label}
        className={`fixed z-11 box-border flex flex-col overflow-y-auto rounded-xl border border-line bg-white shadow-panel mobile:inset-x-0! mobile:top-auto! mobile:bottom-[calc(100vh_-_var(--app-top,0px)_-_var(--app-height,100vh))]! mobile:max-h-[calc(var(--app-height,100vh)*0.8)]! mobile:w-auto! mobile:rounded-b-none mobile:border-x-0 mobile:border-b-0 mobile:pb-3 mobile:shadow-panel-up ${className}`}
        style={position}
      >
        {sheetTitle && (
          <div className="hidden mobile:block">
            <PopoverHeader title={sheetTitle}>
              <ActionButton icon="close" label="關閉" layout="icon" onClick={onClose} />
            </PopoverHeader>
          </div>
        )}
        {list ? <div className="p-2">{children}</div> : children}
      </div>
    </>
  )
}

/** 小視窗的標題列；children 為右邊的按鈕 */
export function PopoverHeader({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="flex h-12.5 flex-none items-center border-b border-b-line pr-2 pl-4">
      <span className="min-w-0 flex-1 truncate text-15 font-semibold">{title}</span>
      {children}
    </div>
  )
}
