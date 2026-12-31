import { useEffect, useRef, useState } from 'react'
import type { ColorParts } from '../core/color'
import { formatColor, parseColor } from '../core/color'

interface Props {
  /** 目前的顏色（`#rrggbb` 或 `rgba(...)`） */
  value: string
  disabled?: boolean
  /** 調整中即時預覽，不算修改 */
  onPreview?: (color: string) => void
  /** 選定顏色或放開滑桿時 */
  onChange: (color: string) => void
}

const ALPHA_STEP = 5

/** 瀏覽器選色器＋透明度滑桿（0～100%，每格 5%） */
export function ColorEditor({ value, disabled = false, onPreview, onChange }: Props) {
  const parts = parseColor(value) ?? { hex: '#000000', alpha: 1 }
  /** 拖曳中尚未選定的顏色；選定後清除，改顯示 value */
  const [draft, setDraft] = useState<ColorParts | null>(null)
  const shown = draft ?? parts
  const colorRef = useRef<HTMLInputElement>(null)
  const alphaRef = useRef<HTMLInputElement>(null)
  const latest = useRef<ColorParts | null>(null)

  // React 的 onChange 是 input 事件（拖曳中持續觸發）；原生 change 才是放開或關閉選色器時
  useEffect(() => {
    const commit = () => {
      if (latest.current) onChange(formatColor(latest.current))
      latest.current = null
      setDraft(null)
    }
    const inputs = [colorRef.current, alphaRef.current]
    inputs.forEach((el) => el?.addEventListener('change', commit))
    return () => inputs.forEach((el) => el?.removeEventListener('change', commit))
  }, [onChange])

  const preview = (next: ColorParts) => {
    latest.current = next
    setDraft(next)
    onPreview?.(formatColor(next))
  }

  return (
    <div className="flex items-center gap-2 text-12 text-muted">
      <input
        ref={colorRef}
        type="color"
        aria-label="自訂顏色"
        className="h-7 w-10 flex-none cursor-pointer border-none bg-transparent p-0 disabled:opacity-40 mobile:h-9"
        value={shown.hex}
        disabled={disabled}
        onChange={(e) => preview({ ...shown, hex: e.target.value })}
      />
      <label className="flex min-w-0 flex-1 items-center gap-2">
        透明度
        <input
          ref={alphaRef}
          type="range"
          min={0}
          max={100}
          step={ALPHA_STEP}
          className="min-w-0 flex-1 accent-accent"
          value={Math.round(shown.alpha * 100)}
          disabled={disabled}
          onChange={(e) => preview({ ...shown, alpha: Number(e.target.value) / 100 })}
        />
        <span className="w-9 text-right tabular-nums">{Math.round(shown.alpha * 100)}%</span>
      </label>
    </div>
  )
}
