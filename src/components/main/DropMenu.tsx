import { useLayoutEffect, useRef, useState } from 'react'
import type { CSSProperties, ReactNode, RefObject } from 'react'
import { NO_SHORTCUTS, useOverlay } from '../page/overlays'

interface Props {
  label: string
  /** 按下的按鈕 */
  anchor: RefObject<HTMLElement | null>
  /** bar：對齊所在那組按鈕的左緣；button：對齊按鈕，手機改為對齊畫面右緣 */
  align?: 'bar' | 'button'
  onClose: () => void
  /** 在那組按鈕上方展開（畫面下方的按鈕） */
  up?: boolean
  className?: string
  children: ReactNode
}

/** 與按鈕的距離 */
const GAP = 10
const MARGIN = 12

/** 上方按鈕的選單：電腦與手機都在那組按鈕下方展開；點其他地方或按 Esc 關閉 */
export function DropMenu({ label, anchor, align = 'bar', up = false, onClose, className = '', children }: Props) {
  const [position, setPosition] = useState<CSSProperties>({ visibility: 'hidden' })
  const panel = useRef<HTMLDivElement>(null)
  useOverlay({ close: onClose, shortcuts: NO_SHORTCUTS, menu: panel })

  useLayoutEffect(() => {
    const place = () => {
      const button = anchor.current
      const bar = button?.closest('[data-bar]')?.getBoundingClientRect()
      if (!button || !bar) return
      const top = bar.bottom + GAP
      const left = align === 'bar' ? bar.left : button.getBoundingClientRect().left
      if (up) setPosition({ bottom: window.innerHeight - bar.top + GAP, left, maxHeight: bar.top - GAP - MARGIN })
      else setPosition({ top, left, maxHeight: `calc(var(--app-top, 0px) + var(--app-height, 100vh) - ${top + MARGIN}px)` })
    }
    place()
    window.addEventListener('resize', place)
    return () => window.removeEventListener('resize', place)
  }, [anchor, align, up])

  return (
    <>
      <div className="fixed inset-0 z-30" onClick={onClose} />
      <div
        ref={panel}
        role="dialog"
        aria-label={label}
        className={`fixed z-31 box-border flex flex-col rounded-xl border border-line bg-white text-ink shadow-panel ${align === 'button' ? 'mobile:right-3 mobile:left-auto!' : ''} ${className}`}
        style={position}
      >
        {children}
      </div>
    </>
  )
}
