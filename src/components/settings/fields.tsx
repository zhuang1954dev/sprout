import type { ReactNode } from 'react'
import { Icon } from '../Icon'
import { Segmented } from '../page/Segmented'

/** 設定頁的一組項目：小標題與有外框的清單 */
export function SettingsCard({ heading, note, children }: { heading?: string; note?: string; children: ReactNode }) {
  return (
    <>
      {heading && <h2 className="m-0 pt-5 pb-2 text-14 font-semibold">{heading}</h2>}
      {note && <h3 className="mt-0 mb-1.5 text-13 font-normal text-subtle not-first:mt-2.5">{note}</h3>}
      <div className="overflow-hidden rounded-xl border border-line bg-white">{children}</div>
    </>
  )
}

const rowClass = 'box-border flex min-h-11.5 items-center gap-3 border-t border-t-line px-4 py-1.5 first:border-t-0'

/** 一列設定：左邊名稱、右邊控制項 */
export function SettingRow({ label, disabled, className = '', onClick, children }: { label: ReactNode; disabled?: boolean; className?: string; onClick?: () => void; children: ReactNode }) {
  return (
    <div className={`${rowClass} ${className}`} onClick={onClick}>
      <span className={`min-w-18 flex-1 text-14 ${disabled ? 'text-faint' : ''}`}>{label}</span>
      {children}
    </div>
  )
}

/** 開啟另一頁的設定：右邊寫出目前的選擇 */
export function LinkRow({ label, value, onClick }: { label: string; value: string; onClick: () => void }) {
  return (
    <button
      type="button"
      className={`${rowClass} w-full cursor-pointer border-x-0 border-b-0 bg-transparent text-left font-family-inherit text-14 text-ink hover:bg-hover`}
      onClick={onClick}
    >
      <span className="min-w-18 flex-1">{label}</span>
      <span className="flex items-center gap-1.5 text-subtle">
        {value}
        <Icon name="chevronRight" size={16} />
      </span>
    </button>
  )
}

/** 開關設定 */
export function SwitchRow({ label, checked, onChange }: { label: string; checked: boolean; onChange: (checked: boolean) => void }) {
  return (
    <SettingRow label={label}>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        className="relative h-6 w-10 flex-none cursor-pointer rounded-full border-none bg-line p-0 after:absolute after:top-0.75 after:left-0.75 after:size-4.5 after:rounded-full after:bg-white after:shadow-segment after:transition-transform after:duration-(--motion-duration) after:delay-(--motion-delay) aria-checked:bg-accent aria-checked:after:translate-x-4 mobile:before:absolute mobile:before:-inset-2.5"
        onClick={() => onChange(!checked)}
      />
    </SettingRow>
  )
}

/** 多選一：電腦列出所有選項，手機為下拉選單 */
export function ChoiceRow<T extends string>({
  label,
  options,
  value,
  className = '',
  onLocked,
  onChange,
}: {
  label: string
  options: readonly (readonly [T, string])[]
  value: T
  className?: string
  /** 目前不可使用：整列變淡，點下去時執行（說明原因） */
  onLocked?: () => void
  onChange: (value: T) => void
}) {
  const change = onLocked ? () => undefined : onChange
  return (
    <SettingRow label={label} className={`${className} ${onLocked ? 'opacity-45' : ''}`} onClick={onLocked}>
      <Segmented label={label} options={options} value={value} disabled={onLocked !== undefined} onChange={change} className="mobile:hidden" />
      <select
        aria-label={label}
        className="hidden min-h-10 max-w-45 rounded-lg border border-line bg-white px-2 font-family-inherit text-16 text-ink mobile:block"
        value={value}
        onChange={(e) => change(e.target.value as T)}
      >
        {options.map(([option, text]) => (
          <option key={option} value={option}>
            {text}
          </option>
        ))}
      </select>
    </SettingRow>
  )
}

/** 設定列右邊的按鈕 */
export const settingButton =
  'min-h-7.5 flex-none cursor-pointer rounded-lg border border-line bg-white px-2.5 py-1 font-family-inherit text-13 text-ink hover:enabled:bg-hover disabled:cursor-default disabled:text-faint aria-expanded:border-accent aria-expanded:bg-accent-soft mobile:min-h-10'
