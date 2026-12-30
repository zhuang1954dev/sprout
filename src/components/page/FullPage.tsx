import { useEffect, useRef } from 'react'
import type { ReactNode } from 'react'
import type { ShortcutAction } from '../../core/shortcuts'
import { ToastHost } from '../ToastHost'
import { ActionButton } from './ActionButton'
import { NO_SHORTCUTS, useOverlay } from './overlays'

interface Props {
  title: string
  /** 左上角箭頭與 Esc：回到打開之前的畫面；沒有可以返回的畫面時省略，改用 leading */
  onBack?: () => void
  /** 沒有返回箭頭時，放在同一個位置的按鈕 */
  leading?: ReactNode
  /** 標題列右邊的按鈕 */
  actions?: ReactNode
  /** 這一頁有作用的快捷鍵；預設都沒有作用 */
  shortcuts?: readonly ShortcutAction[]
  children: ReactNode
}

/** 蓋住整個工作區的頁面：標題列與內容；開著時畫布的快捷鍵沒有作用 */
export function FullPage({ title, onBack, leading, actions, shortcuts = NO_SHORTCUTS, children }: Props) {
  const page = useRef<HTMLDivElement>(null)
  useOverlay({ close: onBack, shortcuts })
  useEffect(() => page.current?.focus({ preventScroll: true }), [])

  return (
    <div
      ref={page}
      role="dialog"
      aria-modal="true"
      aria-label={title}
      tabIndex={-1}
      className="fixed inset-x-0 top-[var(--app-top,0px)] z-45 flex h-[var(--app-height,100%)] flex-col bg-surface text-14 text-ink outline-none"
    >
      <header className="flex h-15 flex-none items-center gap-1 border-b border-b-line bg-white px-4 mobile:h-16 mobile:px-2">
        {onBack ? <ActionButton icon="back" label="返回" layout="icon" onClick={onBack} /> : leading}
        <h1 className="m-0 min-w-0 flex-1 truncate pl-1.5 text-18 font-semibold">{title}</h1>
        {actions}
      </header>
      <ToastHost className="relative mobile:absolute mobile:inset-x-0 mobile:bottom-22" />
      {children}
    </div>
  )
}
