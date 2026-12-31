import { Icon } from '../Icon'
import type { IconName } from '../Icon'

interface Props {
  icon?: IconName
  /** 圖示顏色；省略時同文字 */
  iconColor?: string
  label: string
  /** 右邊的說明，例如「目前位置」 */
  note?: string
  disabled?: boolean
  /** 目前的選項：以底色標示 */
  active?: boolean
  /** 選項多時每一列較矮 */
  dense?: boolean
  onClick: () => void
}

/** 小視窗中的一列選項 */
export function PopoverItem({ icon, iconColor, label, note, disabled, active, dense, onClick }: Props) {
  return (
    <button
      type="button"
      className={`flex ${dense ? 'min-h-9' : 'min-h-10'} w-full flex-none cursor-pointer items-center gap-2.75 rounded-lg border-none px-3 text-left font-family-inherit text-14 ${
        active ? 'bg-accent-soft text-accent-strong' : 'bg-transparent text-ink hover:enabled:bg-hover'
      } disabled:cursor-default disabled:text-subtle mobile:min-h-11`}
      aria-current={active || undefined}
      disabled={disabled}
      onClick={onClick}
    >
      {icon && (
        <span className="flex" style={iconColor ? { color: iconColor } : undefined}>
          <Icon name={icon} size={18} />
        </span>
      )}
      <span className="min-w-0 flex-1 truncate">{label}</span>
      {note && <span className="max-w-3/5 flex-none truncate text-13 text-subtle">{note}</span>}
    </button>
  )
}
