import type { CSSProperties, ReactNode } from 'react'
import { useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { isMobile } from '../mobile'
import { useOptionKeys } from './useOptionKeys'

interface Props {
  label: string
  /** 按下的按鈕；選單在它的正下方 */
  anchor: () => Element | null | undefined
  /** 選單的右緣不超出這個元素；省略時只限制在畫面內 */
  within?: () => Element | null | undefined
  onClose: () => void
  className?: string
  children: ReactNode
}

/** 與按鈕的距離，以及與畫面邊緣的最小距離 */
const GAP = 4
const MARGIN = 8
const MOBILE_MARGIN = 12

/** 在按鈕正下方展開，暫時蓋住內容；點其他地方或按 Esc 就收起。下方放不下時在空間較大的一邊，不蓋住虛擬鍵盤 */
export function DropMenu({ label, anchor, within, onClose, className = '', children }: Props) {
  const menu = useRef<HTMLDivElement>(null)
  const [position, setPosition] = useState<CSSProperties>({ visibility: 'hidden' })
  const latest = useRef({ anchor, within, onClose })
  useLayoutEffect(() => {
    latest.current = { anchor, within, onClose }
  })
  useOptionKeys(menu, onClose)

  useLayoutEffect(() => {
    const visual = window.visualViewport
    const place = () => {
      const margin = isMobile() ? MOBILE_MARGIN : MARGIN
      const button = latest.current.anchor()?.getBoundingClientRect()
      if (!button || !menu.current) return
      const right = Math.min(latest.current.within?.()?.getBoundingClientRect().right ?? Infinity, window.innerWidth - margin)
      const bottom = Math.min(window.innerHeight, visual ? visual.offsetTop + visual.height : Infinity)
      const left = Math.max(margin, Math.min(button.left, right - menu.current.offsetWidth))
      const below = bottom - button.bottom - GAP - margin
      const above = button.top - GAP - margin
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
    visual?.addEventListener('resize', place)
    window.addEventListener('pointerdown', onPointerDown, true)
    return () => {
      window.removeEventListener('resize', place)
      visual?.removeEventListener('resize', place)
      window.removeEventListener('pointerdown', onPointerDown, true)
    }
  }, [])

  // 放不下而要捲動時，目前的選項一打開就看得到
  useLayoutEffect(() => {
    menu.current?.querySelector('[aria-pressed="true"]')?.scrollIntoView({ block: 'nearest' })
  }, [position])

  return createPortal(
    <div
      ref={menu}
      role="group"
      aria-label={label}
      className={`fixed z-30 box-border overflow-y-auto rounded-xl border border-line bg-white text-ink shadow-panel ${className}`}
      style={position}
      onMouseDown={(e) => e.preventDefault()}
    >
      {children}
    </div>,
    document.body,
  )
}
