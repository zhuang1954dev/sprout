import { useEffect, useRef, useState } from 'react'
import type { CSSProperties, ReactNode } from 'react'
import { Icon } from './Icon'
import type { IconName } from './Icon'

/** 窄欄的圖示按鈕與按鈕右邊的小視窗；點小視窗外、再按一次按鈕或按 Esc 關閉 */
export function RailPopover({
  icon,
  label,
  buttonClassName,
  children,
}: {
  icon: IconName
  label: string
  buttonClassName: string
  /** 小視窗內容；close 讓內容在點選後關閉小視窗 */
  children: (close: () => void) => ReactNode
}) {
  const button = useRef<HTMLButtonElement>(null)
  const [position, setPosition] = useState<CSSProperties | null>(null)
  const close = () => setPosition(null)

  useEffect(() => {
    if (!position) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      e.stopImmediatePropagation()
      setPosition(null)
    }
    window.addEventListener('keydown', onKeyDown, true)
    return () => window.removeEventListener('keydown', onKeyDown, true)
  }, [position])

  const open = () => {
    const rect = button.current!.getBoundingClientRect()
    setPosition({ left: rect.right + 8, top: rect.top, maxHeight: window.innerHeight - rect.top - 8 })
  }

  return (
    <>
      <button
        ref={button}
        type="button"
        aria-label={label}
        title={label}
        aria-haspopup="dialog"
        aria-expanded={position !== null}
        className={buttonClassName}
        onClick={() => (position ? close() : open())}
      >
        <Icon name={icon} />
      </button>
      {position && (
        <>
          <div className="fixed inset-0 z-40" onClick={close} />
          <div
            role="dialog"
            aria-label={label}
            className="fixed z-41 box-border flex w-65 flex-col overflow-y-auto rounded-lg border border-line-soft bg-sidebar p-2.5 shadow-panel"
            style={position}
          >
            {children(close)}
          </div>
        </>
      )}
    </>
  )
}
