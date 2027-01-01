import type { CSSProperties } from 'react'
import { useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { MARKED, MENU_ITEM } from '../page/menuKeys'
import type { PanelOption } from './useOptionKeys'
import { useOptionKeys } from './useOptionKeys'

interface Props {
  label: string
  options: PanelOption[]
  /** 按下的按鈕；選單在它的正下方 */
  anchor: () => Element | null | undefined
  onClose: () => void
}

/** 與按鈕的距離，以及與畫面邊緣的最小距離 */
const GAP = 4
const MARGIN = 8

/** 電腦的功能列選項：在按鈕正下方展開，暫時蓋住內容；選一個、點其他地方或按 Esc 就收起。下方放不下時在空間較大的一邊 */
export function OptionMenu({ label, options, anchor, onClose }: Props) {
  const menu = useRef<HTMLDivElement>(null)
  const [position, setPosition] = useState<CSSProperties>({ visibility: 'hidden' })
  const latest = useRef({ anchor, onClose })
  useLayoutEffect(() => {
    latest.current = { anchor, onClose }
  })
  useOptionKeys(menu, onClose)

  useLayoutEffect(() => {
    const place = () => {
      const button = latest.current.anchor()?.getBoundingClientRect()
      if (!button || !menu.current) return
      const left = Math.max(MARGIN, Math.min(button.left, window.innerWidth - menu.current.offsetWidth - MARGIN))
      const below = window.innerHeight - button.bottom - GAP - MARGIN
      const above = button.top - GAP - MARGIN
      setPosition(
        menu.current.scrollHeight <= below || below >= above
          ? { left, top: button.bottom + GAP, maxHeight: below }
          : { left, bottom: window.innerHeight - button.top + GAP, maxHeight: above },
      )
    }
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node
      if (!menu.current?.contains(target) && !latest.current.anchor()?.contains(target)) latest.current.onClose()
    }
    place()
    window.addEventListener('resize', place)
    window.addEventListener('pointerdown', onPointerDown, true)
    return () => {
      window.removeEventListener('resize', place)
      window.removeEventListener('pointerdown', onPointerDown, true)
    }
  }, [])

  return createPortal(
    <div
      ref={menu}
      role="group"
      aria-label={label}
      className="fixed z-30 box-border flex min-w-52 flex-col overflow-y-auto rounded-xl border border-line bg-white p-1.5 text-ink shadow-panel"
      style={position}
      onMouseDown={(e) => e.preventDefault()}
    >
      {options.map((option, index) => (
        <button
          key={index}
          type="button"
          aria-pressed={option.selected}
          {...MENU_ITEM}
          title={option.title ?? option.label}
          className={`${MARKED} flex flex-none cursor-pointer flex-col items-start rounded-lg border-none bg-transparent px-2.5 py-1.75 text-left font-family-inherit text-14 text-ink hover:bg-hover aria-pressed:bg-accent-soft aria-pressed:text-accent-strong`}
          onClick={() => {
            onClose()
            option.run()
          }}
        >
          {option.label}
          {option.caption && <span className="text-12 text-subtle">{option.caption}</span>}
        </button>
      ))}
    </div>,
    document.body,
  )
}
