import { EDIT_LOCKS } from '../../core/model'
import { EDIT_LOCK_OPTIONS } from '../editLockOptions'
import { OptionCard } from '../page/OptionCard'
import { useState } from 'react'
import { NOTE_PANEL } from '../../core/features'
import type { AutoNumberEditor, EditFocus, FocusMove } from '../../core/animation'
import {
  AUTO_NUMBER_EDITORS,
  EDIT_FOCUSES,
  FOCUS_MOVES,
  MAX_ANIMATION_MS,
  MAX_EDIT_SCALE_PERCENT,
  MIN_ANIMATION_MS,
  MIN_EDIT_SCALE_PERCENT,
} from '../../core/animation'
import { describeEditWay, focusLock } from '../../core/editWay'
import type { EditWay } from '../../core/editWay'
import { useAnimation, useAnimationStore } from '../animationContext'
import { isMobile } from '../mobile'
import { showToast } from '../toast'
import { ChoiceRow, LinkRow, SettingRow, SettingsCard, SwitchRow } from './fields'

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

/** 數字輸入：輸入中可以暫時是空白，離開欄位時回到目前的設定值 */
function NumberRow({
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
    <SettingRow label={label} disabled={disabled}>
      <label
        title={`${min}～${max} ${unit}`}
        className={`flex min-h-7.5 flex-none items-center gap-1 rounded-lg border border-line px-2.5 text-13 focus-within:border-accent mobile:min-h-10 ${disabled ? 'bg-surface text-faint' : 'bg-white'}`}
      >
        <input
          type="number"
          inputMode="numeric"
          aria-label={label}
          min={min}
          max={max}
          step={step}
          className="field-sizing-content min-w-4 [appearance:textfield] border-none bg-transparent p-0 text-right [&::-webkit-inner-spin-button]:hidden font-family-inherit text-13 text-inherit outline-none disabled:cursor-not-allowed mobile:text-16"
          disabled={disabled}
          value={draft ?? String(value)}
          onChange={(e) => {
            setDraft(e.target.value)
            if (e.target.value.trim() !== '') onChange(Number(e.target.value))
          }}
          onBlur={() => setDraft(null)}
        />
        {unit}
      </label>
    </SettingRow>
  )
}

interface Props {
  editWay: EditWay
  onOpenEditWay: () => void
}

/** 設定頁的「畫面」段：動畫開關、延遲與時間，以及聚焦節點的畫面移動、編輯方式、編輯縮放與編輯焦點，修改立即生效 */
export function ViewSettings({ editWay, onOpenEditWay }: Props) {
  const store = useAnimationStore()
  const settings = useAnimation()
  const lock = focusLock(editWay)

  return (
    <SettingsCard heading="畫面">
      <SwitchRow label="動畫效果" checked={settings.enabled} onChange={(enabled) => store.update({ enabled })} />
      <NumberRow
        label="動畫延遲時間"
        unit="ms"
        min={MIN_ANIMATION_MS}
        max={MAX_ANIMATION_MS}
        step={50}
        value={settings.delayMs}
        disabled={!settings.enabled}
        onChange={(delayMs) => store.update({ delayMs })}
      />
      <NumberRow
        label="動畫時間"
        unit="ms"
        min={MIN_ANIMATION_MS}
        max={MAX_ANIMATION_MS}
        step={50}
        value={settings.durationMs}
        disabled={!settings.enabled}
        onChange={(durationMs) => store.update({ durationMs })}
      />
      <ChoiceRow
        label="聚焦節點的畫面移動"
        options={FOCUS_MOVES.map((value) => [value, FOCUS_MOVE_LABELS[value]] as const)}
        value={settings.focusMove}
        onChange={(focusMove) => store.update({ focusMove })}
      />
      <LinkRow label="編輯方式" value={describeEditWay(editWay, isMobile())} onClick={onOpenEditWay} />
      <SwitchRow label="進入編輯時縮放" checked={settings.editScaleEnabled} onChange={(editScaleEnabled) => store.update({ editScaleEnabled })} />
      <NumberRow
        label="縮放比例"
        unit="%"
        min={MIN_EDIT_SCALE_PERCENT}
        max={MAX_EDIT_SCALE_PERCENT}
        step={10}
        value={settings.editScalePercent}
        disabled={!settings.editScaleEnabled}
        onChange={(editScalePercent) => store.update({ editScalePercent })}
      />
      <div className="border-t border-t-line px-4 py-3 mobile:hidden">
        <div className="text-14">
          編輯時節點置中 <span className="text-13 text-subtle">所有畫布；在畫布左下角改過的畫布除外</span>
        </div>
        <div role="radiogroup" aria-label="編輯時節點置中" className="mt-2 grid grid-cols-3 gap-2">
          {EDIT_LOCKS.map((value) => (
            <OptionCard
              key={value}
              {...EDIT_LOCK_OPTIONS[value]}
              selected={settings.editLock === value}
              onClick={() => store.update({ editLock: value })}
            />
          ))}
        </div>
      </div>
      <ChoiceRow
        label="進入編輯時的焦點"
        className="mobile:hidden"
        options={EDIT_FOCUSES.map((value) => [value, EDIT_FOCUS_LABELS[value]] as const)}
        value={lock?.side ?? settings.editFocus}
        onLocked={lock ? () => showToast(lock.message) : undefined}
        onChange={(editFocus) => store.update({ editFocus })}
      />
      {AUTO_NUMBER_EDITORS.filter((editor) => NOTE_PANEL || editor !== 'note').map((editor) => (
        <SwitchRow
          key={editor}
          label={`換行自動編號：${AUTO_NUMBER_LABELS[editor]}`}
          checked={settings.autoNumber[editor]}
          onChange={(checked) => store.update({ autoNumber: { [editor]: checked } })}
        />
      ))}
    </SettingsCard>
  )
}
