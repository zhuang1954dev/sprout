import { useEffect, useState } from 'react'
import { MAX_ANIMATION_MS, MIN_ANIMATION_MS } from '../core/animation'
import { useAnimation, useAnimationStore } from './animationContext'

const numberInput =
  'box-border w-24 rounded-sm border border-line px-2 py-1 font-family-inherit text-14 text-ink outline-none focus:border-accent disabled:cursor-not-allowed disabled:bg-surface disabled:text-faint mobile:min-h-10 mobile:text-16'

/** 毫秒輸入：輸入中可以暫時是空白，離開欄位時回到目前的設定值 */
function MsField({
  label,
  value,
  disabled,
  onChange,
}: {
  label: string
  value: number
  disabled: boolean
  onChange: (value: number) => void
}) {
  const [draft, setDraft] = useState<string | null>(null)
  return (
    <label className="flex items-center justify-between gap-3 py-2 text-14">
      <span className={disabled ? 'text-faint' : undefined}>{label}</span>
      <span className="flex items-center gap-1.5 text-13 text-muted">
        <input
          type="number"
          inputMode="numeric"
          min={MIN_ANIMATION_MS}
          max={MAX_ANIMATION_MS}
          step={50}
          className={numberInput}
          disabled={disabled}
          value={draft ?? String(value)}
          onChange={(e) => {
            setDraft(e.target.value)
            if (e.target.value.trim() !== '') onChange(Number(e.target.value))
          }}
          onBlur={() => setDraft(null)}
        />
        ms
      </span>
    </label>
  )
}

/** 設定視窗的「動畫」頁籤：開關、延遲與時間，修改立即生效 */
export function AnimationSettings({ onClose }: { onClose: () => void }) {
  const store = useAnimationStore()
  const settings = useAnimation()

  useEffect(() => {
    // 視窗開著時，按鍵不觸發畫布的快捷鍵
    const onKeyDown = (e: KeyboardEvent) => {
      e.stopImmediatePropagation()
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKeyDown, true)
    return () => window.removeEventListener('keydown', onKeyDown, true)
  }, [onClose])

  return (
    <>
      <div className="min-h-0 flex-1 overflow-y-auto px-3.5 pb-2">
        <div className="flex items-center justify-between gap-3 py-2 text-14">
          <span id="animation-enabled-label">動畫效果</span>
          <button
            type="button"
            role="switch"
            aria-checked={settings.enabled}
            aria-labelledby="animation-enabled-label"
            className="relative h-5 w-9 flex-none cursor-pointer rounded-full border-none bg-line p-0 after:absolute after:top-0.5 after:left-0.5 after:size-4 after:rounded-full after:bg-white after:shadow-segment after:transition-transform after:duration-(--motion-duration) after:delay-(--motion-delay) aria-checked:bg-accent aria-checked:after:translate-x-4"
            onClick={() => store.update({ enabled: !settings.enabled })}
          />
        </div>
        <MsField
          label="動畫延遲時間"
          value={settings.delayMs}
          disabled={!settings.enabled}
          onChange={(delayMs) => store.update({ delayMs })}
        />
        <MsField
          label="動畫時間"
          value={settings.durationMs}
          disabled={!settings.enabled}
          onChange={(durationMs) => store.update({ durationMs })}
        />
        <p className="mt-1 mb-0 text-12 text-muted">
          延遲與時間範圍 {MIN_ANIMATION_MS}～{MAX_ANIMATION_MS} ms；關閉後動畫直接完成。登入時跨裝置同步。
        </p>
      </div>
      <div className="flex justify-end gap-1.5 border-t border-t-line-soft px-3.5 py-2.5">
        <button
          type="button"
          className="cursor-pointer rounded-sm border border-accent bg-accent px-3.5 py-1 font-inherit text-13 text-white mobile:min-h-10"
          onClick={onClose}
        >
          完成
        </button>
      </div>
    </>
  )
}
