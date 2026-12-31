import { useEffect, useRef } from 'react'
import { useOverlay } from '../page/overlays'

/** 在原位修改名稱：開啟時全選；Enter 或點其他地方完成，Esc 或沒有輸入時保留原名 */
export function NameField({
  label,
  name,
  onDone,
  className = 'h-8.5 flex-1',
}: {
  label: string
  name: string
  onDone: (name: string | null) => void
  /** 輸入框的高度與寬度 */
  className?: string
}) {
  const input = useRef<HTMLInputElement>(null)
  const finished = useRef(false)

  const finish = (value: string | null) => {
    // 移除輸入框時也會觸發 blur，只處理第一次
    if (finished.current) return
    finished.current = true
    const next = value?.trim()
    onDone(next && next !== name ? next : null)
  }
  useOverlay({ close: () => finish(null) })

  useEffect(() => {
    input.current?.focus({ preventScroll: true })
    input.current?.select()
    input.current?.scrollIntoView({ block: 'nearest' })
    // 畫布與工具列的按鈕不搶焦點，點其他地方時由這裡結束修改
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Element
      // 「完成」按鈕放開時才結束，避免按到同一個位置換上的按鈕
      if (target !== input.current && !target.closest('[data-finish-rename]')) input.current?.blur()
    }
    window.addEventListener('pointerdown', onPointerDown, true)
    return () => window.removeEventListener('pointerdown', onPointerDown, true)
  }, [])

  return (
    <input
      ref={input}
      type="text"
      aria-label={label}
      defaultValue={name}
      className={`box-border min-w-0 rounded-lg border border-accent bg-white px-2 font-family-inherit text-14 text-ink outline-none mobile:text-16 ${className}`}
      onBlur={(e) => finish(e.target.value)}
      onKeyDown={(e) => {
        if (e.nativeEvent.isComposing || e.key !== 'Enter') return
        e.preventDefault()
        finish(e.currentTarget.value)
      }}
    />
  )
}
