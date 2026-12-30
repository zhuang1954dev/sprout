import { useState } from 'react'
import type { ReactNode } from 'react'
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
  /** 一定要有顏色：不顯示「預設」 */
  noDefault?: boolean
  /** 排列這一列顏色，例如前面加上名稱；省略時置於左右留白中 */
  layout?: (swatches: ReactNode) => ReactNode
}

const cell = 'flex h-11 disabled:cursor-default disabled:opacity-40 min-w-0 cursor-pointer items-center justify-center border-none bg-transparent p-0 px-1 mobile:flex-1 mobile:px-0 aria-pressed:[&>span]:outline-2 aria-pressed:[&>span]:outline-offset-2 aria-pressed:[&>span]:outline-accent'
const dot = 'box-border flex size-6.25 items-center justify-center rounded-full border border-line mobile:size-5.75'

/** 一列圓形顏色：預設（紅斜線）、色票、自訂（＋） */
export function ColorSwatches({ value, presets, fallback, onPreview, onChange, noDefault, layout }: Props) {
  const custom = value !== undefined && !presets.includes(value)
  const [open, setOpen] = useState(custom)
  const swatches = (
    <>
        {!noDefault && (
        <button type="button" title="預設" aria-label="預設" aria-pressed={value === undefined} className={cell} onClick={() => onChange(undefined)}>
          <span className={`${dot} bg-[linear-gradient(135deg,var(--color-white)_46%,var(--color-danger)_46%_54%,var(--color-white)_54%)]`} />
        </button>
        )}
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
    </>
  )
  return (
    <>
      {layout ? layout(<div className="-ml-1 flex min-w-0 flex-1 items-center">{swatches}</div>) : <div className="flex items-center px-2.5 py-1">{swatches}</div>}
      {open && (
        <div className="mx-3 mb-1 rounded-lg bg-surface px-2.5 py-1.5 mobile:mx-2.5">
          <ColorEditor value={value ?? fallback} disabled={false} onPreview={onPreview} onChange={onChange} />
        </div>
      )}
    </>
  )
}
