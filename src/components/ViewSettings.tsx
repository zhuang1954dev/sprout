import { INDEPENDENT_NOTES } from '../core/features'
import { useEffect, useState } from 'react'
import type { AutoNumberEditor, EditFocus, FocusMove } from '../core/animation'
import {
  AUTO_NUMBER_EDITORS,
  EDIT_FOCUSES,
  FOCUS_MOVES,
  MAX_ANIMATION_MS,
  MAX_EDIT_SCALE_PERCENT,
  MIN_ANIMATION_MS,
  MIN_EDIT_SCALE_PERCENT,
} from '../core/animation'
import { useAnimation, useAnimationStore } from './animationContext'

const FOCUS_MOVE_LABELS: Record<FocusMove, string> = {
  center: '置中',
  visible: '超出畫面才移動',
  none: '不移動',
}

const EDIT_FOCUS_LABELS: Record<EditFocus, string> = {
  panel: '編輯面板',
  node: '節點',
}

const AUTO_NUMBER_LABELS: Record<AutoNumberEditor, string> = {
  node: '節點',
  editPanel: '編輯面板',
  note: '備註',
  relationLabel: '關聯線標籤',
}

const switchButton =
  'relative h-5 w-9 flex-none cursor-pointer rounded-full border-none bg-line p-0 after:absolute after:top-0.5 after:left-0.5 after:size-4 after:rounded-full after:bg-white after:shadow-segment after:transition-transform after:duration-(--motion-duration) after:delay-(--motion-delay) aria-checked:bg-accent aria-checked:after:translate-x-4'

const radioButton =
  'flex-1 cursor-pointer rounded-sm border border-line bg-white px-2 py-1 font-family-inherit text-13 text-ink aria-checked:border-accent aria-checked:bg-accent-soft aria-checked:font-semibold mobile:min-h-10'

const numberInput =
  'box-border w-24 rounded-sm border border-line px-2 py-1 font-family-inherit text-14 text-ink outline-none focus:border-accent disabled:cursor-not-allowed disabled:bg-surface disabled:text-faint mobile:min-h-10 mobile:text-16'

/** 數字輸入：輸入中可以暫時是空白，離開欄位時回到目前的設定值 */
function NumberField({
  label,
  unit,
  min,
  max,
  step,
  value,
  disabled,
  onChange,
}: {
  label: string
  unit: string
  min: number
  max: number
  step: number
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
          min={min}
          max={max}
          step={step}
          className={numberInput}
          disabled={disabled}
          value={draft ?? String(value)}
          onChange={(e) => {
            setDraft(e.target.value)
            if (e.target.value.trim() !== '') onChange(Number(e.target.value))
          }}
          onBlur={() => setDraft(null)}
        />
        {unit}
      </span>
    </label>
  )
}

/** 設定視窗的「畫面」頁籤：動畫開關、延遲與時間，以及聚焦節點的畫面移動、編輯縮放與編輯焦點，修改立即生效 */
export function ViewSettings({ onClose }: { onClose: () => void }) {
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
            className={switchButton}
            onClick={() => store.update({ enabled: !settings.enabled })}
          />
        </div>
        <NumberField
          label="動畫延遲時間"
          unit="ms"
          min={MIN_ANIMATION_MS}
          max={MAX_ANIMATION_MS}
          step={50}
          value={settings.delayMs}
          disabled={!settings.enabled}
          onChange={(delayMs) => store.update({ delayMs })}
        />
        <NumberField
          label="動畫時間"
          unit="ms"
          min={MIN_ANIMATION_MS}
          max={MAX_ANIMATION_MS}
          step={50}
          value={settings.durationMs}
          disabled={!settings.enabled}
          onChange={(durationMs) => store.update({ durationMs })}
        />
        <p className="mt-1 mb-0 text-12 text-muted">
          延遲與時間範圍 {MIN_ANIMATION_MS}～{MAX_ANIMATION_MS} ms；關閉後動畫直接完成。
        </p>
        <h3 className="mt-4 mb-1 text-12 font-semibold text-subtle">聚焦節點</h3>
        <div className="py-2 text-14">
          <div id="focus-move-label" className="mb-1.5">
            畫面移動
          </div>
          <div role="radiogroup" aria-labelledby="focus-move-label" className="flex gap-1">
            {FOCUS_MOVES.map((value) => (
              <button
                key={value}
                type="button"
                role="radio"
                aria-checked={settings.focusMove === value}
                className={radioButton}
                onClick={() => store.update({ focusMove: value })}
              >
                {FOCUS_MOVE_LABELS[value]}
              </button>
            ))}
          </div>
        </div>
        <div className="flex items-center justify-between gap-3 py-2 text-14">
          <span id="edit-scale-label">進入編輯時縮放</span>
          <button
            type="button"
            role="switch"
            aria-checked={settings.editScaleEnabled}
            aria-labelledby="edit-scale-label"
            className={switchButton}
            onClick={() => store.update({ editScaleEnabled: !settings.editScaleEnabled })}
          />
        </div>
        <NumberField
          label="縮放比例"
          unit="%"
          min={MIN_EDIT_SCALE_PERCENT}
          max={MAX_EDIT_SCALE_PERCENT}
          step={10}
          value={settings.editScalePercent}
          disabled={!settings.editScaleEnabled}
          onChange={(editScalePercent) => store.update({ editScalePercent })}
        />
        <div className="py-2 text-14 mobile:hidden">
          <div id="edit-focus-label" className="mb-1.5">
            進入編輯時的焦點
          </div>
          <div role="radiogroup" aria-labelledby="edit-focus-label" className="flex gap-1">
            {EDIT_FOCUSES.map((value) => (
              <button
                key={value}
                type="button"
                role="radio"
                aria-checked={settings.editFocus === value}
                className={radioButton}
                onClick={() => store.update({ editFocus: value })}
              >
                {EDIT_FOCUS_LABELS[value]}
              </button>
            ))}
          </div>
        </div>
        <div className="py-2 text-14">
          <div className="mb-0.5">換行自動編號</div>
          {AUTO_NUMBER_EDITORS.filter((editor) => INDEPENDENT_NOTES || editor !== 'note').map((editor) => (
            <div key={editor} className="flex items-center justify-between gap-3 py-1.5 pl-3 text-14">
              <span id={`auto-number-${editor}`}>{AUTO_NUMBER_LABELS[editor]}</span>
              <button
                type="button"
                role="switch"
                aria-checked={settings.autoNumber[editor]}
                aria-labelledby={`auto-number-${editor}`}
                className={switchButton}
                onClick={() => store.update({ autoNumber: { [editor]: !settings.autoNumber[editor] } })}
              />
            </div>
          ))}
        </div>
        <p className="mt-1 mb-0 text-12 text-muted">
          縮放比例範圍 {MIN_EDIT_SCALE_PERCENT}～{MAX_EDIT_SCALE_PERCENT}%；關閉後進入編輯不調整縮放。換行自動編號：在「1. 」開頭的行換行時補上下一個編號。以上設定登入時跨裝置同步。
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
