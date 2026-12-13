import { useEffect, useRef, useState } from 'react'
import type { CSSProperties } from 'react'
import { Icon, type IconName } from './Icon'

export interface MenuItem {
  label: string
  run: () => void
  disabled?: boolean
  danger?: boolean
}

const MORE_BUTTON =
  'flex size-8 flex-none cursor-pointer items-center justify-center rounded-lg border-none bg-transparent p-0 text-subtle hover:bg-sidebar-active mobile:size-10'

/** 「⋯」按鈕與下拉選單；點選單外或按 Esc 關閉。icon、buttonClassName 可換成其他按鈕 */
export function ItemMenu({
  label,
  items,
  icon = 'more',
  buttonClassName = MORE_BUTTON,
  disabled,
}: {
  label: string
  items: MenuItem[]
  icon?: IconName
  buttonClassName?: string
  disabled?: boolean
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
        <Icon name={icon} />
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
                role="menuitem"
                disabled={item.disabled}
                className={`flex h-9 cursor-pointer items-center rounded-md border-none bg-transparent px-3 text-left font-inherit text-14 hover:enabled:bg-hover disabled:cursor-default disabled:text-faint mobile:h-11 mobile:text-15 ${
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
          </div>
        </>
      )}
    </>
  )
}
