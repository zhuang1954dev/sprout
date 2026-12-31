import type { ReactNode } from 'react'
import { ColorSwatches } from '../page/ColorSwatches'

/** 一列設定：左邊名稱、右邊選項 */
export function StyleRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div role="group" aria-label={label} className="flex min-h-11.5 items-center gap-2 px-3.5 mobile:gap-1.5 mobile:px-2.5">
      <span className="w-8 flex-none text-13 text-subtle">{label}</span>
      {children}
    </div>
  )
}

export interface StyleOption<T> {
  value: T
  /** 滑鼠停留與螢幕閱讀器的名稱 */
  label: string
  /** 畫出套用後的樣子；省略時顯示名稱 */
  preview?: ReactNode
}

interface OptionRowProps<T> {
  label: string
  options: readonly StyleOption<T>[]
  value: T
  onChange: (value: T) => void
}

/** 一列可以選一個的選項 */
export function OptionRow<T>({ label, options, value, onChange }: OptionRowProps<T>) {
  return (
    <StyleRow label={label}>
      {options.map((option) => (
        <button
          key={option.label}
          type="button"
          title={option.label}
          aria-label={option.label}
          aria-pressed={option.value === value}
          className="flex h-9 min-w-11.5 cursor-pointer items-center justify-center rounded-lg border-none bg-tile px-2.25 font-family-inherit text-13 text-ink hover:enabled:not-aria-pressed:bg-hover disabled:cursor-default disabled:text-faint aria-pressed:bg-accent-soft aria-pressed:font-semibold aria-pressed:text-accent-strong aria-pressed:outline-2 aria-pressed:outline-accent mobile:shrink"
          onClick={() => onChange(option.value)}
        >
          {option.preview ?? option.label}
        </button>
      ))}
    </StyleRow>
  )
}

interface ColorRowProps {
  label?: string
  value: string | undefined
  presets: readonly string[]
  fallback: string
  onPreview: (color: string) => void
  onChange: (color: string | undefined) => void
}

/** 一列顏色；「自訂」在下方多出一列 */
export function ColorRow({ label = '顏色', ...props }: ColorRowProps) {
  return <ColorSwatches {...props} layout={(swatches) => <StyleRow label={label}>{swatches}</StyleRow>} />
}

/** 執行動作的按鈕（不是選項），例如「統一寬度」 */
export function StyleAction({ label, title = label, disabled, onClick }: { label: string; title?: string; disabled?: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      title={title}
      className="h-7.5 flex-none cursor-pointer rounded-lg border border-line bg-white px-2.5 font-family-inherit text-13 text-ink hover:enabled:bg-hover disabled:cursor-default disabled:text-faint mobile:h-9"
      disabled={disabled}
      onClick={onClick}
    >
      {label}
    </button>
  )
}

/** 畫出線的粗細與線型 */
export function LinePreview({ width = 2, line = 'solid' }: { width?: number; line?: 'solid' | 'dashed' | 'dotted' }) {
  return <span className="block w-7.5" style={{ borderTop: `${width}px ${line} currentColor` }} />
}
