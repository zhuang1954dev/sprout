import { useState } from 'react'
import { ColorEditor } from '../ColorEditor'
import { Icon } from '../Icon'

interface Props {
  /** 目前的顏色；undefined 為預設 */
  value: string | undefined
  presets: readonly string[]
  /** 「自訂」第一次打開、目前為預設時的起始顏色 */
  fallback: string
  /** 調整中即時預覽，不算修改 */
  onPreview: (color: string) => void
  /** 選定顏色（undefined 為還原預設） */
  onChange: (color: string | undefined) => void
}

const cell = 'flex h-11 min-w-0 cursor-pointer items-center justify-center border-none bg-transparent p-0 px-1 mobile:flex-1 mobile:px-0 aria-pressed:[&>span]:outline-2 aria-pressed:[&>span]:outline-offset-2 aria-pressed:[&>span]:outline-accent'
const dot = 'box-border flex size-6.25 items-center justify-center rounded-full border border-line mobile:size-5.75'

/** 一列圓形顏色：預設（紅斜線）、色票、自訂（＋） */
export function ColorSwatches({ value, presets, fallback, onPreview, onChange }: Props) {
  const custom = value !== undefined && !presets.includes(value)
  const [open, setOpen] = useState(custom)
  return (
    <>
      <div className="flex items-center px-2.5 py-1">
        <button type="button" title="預設" aria-label="預設" aria-pressed={value === undefined} className={cell} onClick={() => onChange(undefined)}>
          <span className={`${dot} bg-[linear-gradient(135deg,var(--color-white)_46%,var(--color-danger)_46%_54%,var(--color-white)_54%)]`} />
        </button>
        {presets.map((color, index) => (
          <button key={index} type="button" title={color} aria-label={color} aria-pressed={value === color} className={cell} onClick={() => onChange(color)}>
            <span className={dot} style={{ background: color }} />
          </button>
        ))}
        <button type="button" title="自訂" aria-label="自訂" aria-pressed={custom} aria-expanded={open} className={cell} onClick={() => setOpen(!open)}>
          <span className={`${dot} bg-white`}>
            <Icon name="plus" size={14} />
          </span>
        </button>
      </div>
      {open && (
        <div className="px-3.5 pb-3">
          <ColorEditor value={value ?? fallback} disabled={false} onPreview={onPreview} onChange={onChange} />
        </div>
      )}
    </>
  )
}
