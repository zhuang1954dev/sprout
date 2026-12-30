import type { MouseEvent } from 'react'
import { useState } from 'react'
import { ColorEditor } from './ColorEditor'
import { toolbarButtonBase } from './ui'

interface Props {
  /** 目前的顏色；undefined 為預設 */
  value: string | undefined
  /** 預設色 */
  presets: readonly string[]
  /** 「自訂」第一次打開、目前為預設時的起始顏色 */
  fallback: string
  disabled: boolean
  /** 調整中即時預覽，不算修改 */
  onPreview: (color: string) => void
  /** 選定顏色（undefined 為還原預設），算一步 */
  onChange: (color: string | undefined) => void
  /** 不提供「預設」（例如標籤顏色） */
  noDefault?: boolean
}

const swatchClass = `${toolbarButtonBase} h-6 w-6 p-0 text-13 hover:enabled:brightness-95 disabled:opacity-40 aria-pressed:ring-1 aria-pressed:ring-accent mobile:h-9 mobile:min-h-9 mobile:w-auto mobile:min-w-0 mobile:flex-1 mobile:px-1 mobile:py-0`
const textClass = `${toolbarButtonBase} px-2.5 py-1 text-13 aria-pressed:ring-1 aria-pressed:ring-accent mobile:min-h-9 mobile:min-w-0 mobile:flex-[1_0_auto] mobile:px-1 mobile:py-0 mobile:whitespace-nowrap`

/** 預設、預設色與「自訂」（瀏覽器選色器＋透明度滑桿） */
export function ColorPicker({ value, presets, fallback, disabled, onPreview, onChange, noDefault = false }: Props) {
  const isCustom = value !== undefined && !presets.includes(value)
  const [open, setOpen] = useState(isCustom)
  const keepFocus = (e: MouseEvent) => e.preventDefault()

  return (
    <>
      <div className="mb-1 flex flex-wrap items-center gap-1">
        {!noDefault && (
          <button
            type="button"
            title="預設"
            aria-pressed={value === undefined}
            className={textClass}
            disabled={disabled}
            onMouseDown={keepFocus}
            onClick={() => onChange(undefined)}
          >
            預設
          </button>
        )}
        {presets.map((c) => (
          <button
            key={c}
            type="button"
            title={c}
            aria-pressed={value === c}
            className={swatchClass}
            style={{ background: c }}
            disabled={disabled}
            onMouseDown={keepFocus}
            onClick={() => onChange(c)}
          />
        ))}
        <button
          type="button"
          title="自訂"
          aria-pressed={isCustom}
          aria-expanded={open}
          className={textClass}
          disabled={disabled}
          onMouseDown={keepFocus}
          onClick={() => setOpen(!open)}
        >
          自訂
        </button>
      </div>
      {open && (
        <div className="mb-2">
          <ColorEditor value={value ?? fallback} disabled={disabled} onPreview={onPreview} onChange={onChange} />
        </div>
      )}
    </>
  )
}
