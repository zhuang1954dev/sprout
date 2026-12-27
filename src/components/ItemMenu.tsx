import { useEffect, useRef, useState } from 'react'
import type { CSSProperties, ReactNode } from 'react'
import { Icon, type IconName } from './Icon'

export interface MenuItem {
  label: string
  run: () => void
  disabled?: boolean
  danger?: boolean
  /** 單選選單：目前的選項為 true，其他為 false */
  checked?: boolean
}

const MORE_BUTTON =
  'flex size-8 flex-none cursor-pointer items-center justify-center rounded-lg border-none bg-transparent p-0 text-subtle hover:bg-sidebar-active mobile:size-10'

/** 「⋯」按鈕與下拉選單；點選單外或按 Esc 關閉。icon、trigger、buttonClassName 可換成其他按鈕 */
export function ItemMenu({
  label,
  items,
  icon = 'more',
  trigger,
  buttonClassName = MORE_BUTTON,
  disabled,
  placement = 'below',
  footer,
}: {
  label: string
  items: MenuItem[]
  icon?: IconName
  /** 按鈕內容；省略時顯示 icon */
  trigger?: ReactNode
  buttonClassName?: string
  disabled?: boolean
  /** below：按鈕下方（放不下時上方）靠右對齊；right：按鈕右邊，靠按鈕底部往上展開 */
  placement?: 'below' | 'right'
  /** 選單最下方的說明文字，以分隔線隔開，不可點選 */
  footer?: string
}) {
  const button = useRef<HTMLButtonElement>(null)
  const [position, setPosition] = useState<CSSProperties | null>(null)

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
    if (placement === 'right') {
      setPosition({ left: rect.right + 4, bottom: Math.max(8, window.innerHeight - rect.bottom) })
      return
    }
    const below = rect.bottom + 200 < window.innerHeight
    setPosition({
      right: Math.max(8, window.innerWidth - rect.right),
      ...(below ? { top: rect.bottom + 4 } : { bottom: window.innerHeight - rect.top + 4 }),
    })
  }

  return (
    <>
      <button
        ref={button}
        type="button"
        aria-label={label}
        title={label}
        aria-haspopup="menu"
        aria-expanded={position !== null}
        disabled={disabled}
        className={buttonClassName}
        onMouseDown={(e) => e.preventDefault()}
        onClick={(e) => {
          e.stopPropagation()
          if (position) setPosition(null)
          else open()
        }}
      >
        {trigger ?? <Icon name={icon} />}
      </button>
      {position && (
        <>
          <div
            className="fixed inset-0 z-40"
            onClick={(e) => {
              e.stopPropagation()
              setPosition(null)
            }}
          />
          <div
            role="menu"
            aria-label={label}
            className="fixed z-41 flex min-w-40 flex-col rounded-lg border border-line-soft bg-white p-1 shadow-panel"
            style={position}
          >
            {items.map((item) => (
              <button
                key={item.label}
                type="button"
                role={item.checked === undefined ? 'menuitem' : 'menuitemradio'}
                aria-checked={item.checked}
                disabled={item.disabled}
                className={`flex h-9 cursor-pointer items-center rounded-md border-none bg-transparent px-3 text-left font-inherit text-14 hover:enabled:bg-hover disabled:cursor-default disabled:text-faint aria-checked:bg-accent-soft aria-checked:text-accent-strong mobile:h-11 mobile:text-15 ${
                  item.danger ? 'text-danger' : 'text-ink'
                }`}
                onClick={(e) => {
                  e.stopPropagation()
                  setPosition(null)
                  item.run()
                }}
              >
                {item.label}
              </button>
            ))}
            {footer && (
              <div
                className="mt-1 cursor-default border-t border-t-line-soft px-3 pt-1.5 pb-1 text-11 text-faint select-text"
                onClick={(e) => e.stopPropagation()}
              >
                {footer}
              </div>
            )}
          </div>
        </>
      )}
    </>
  )
}
