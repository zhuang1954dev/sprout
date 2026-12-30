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
  onClick: () => void
}

/** 小視窗中的一列選項 */
export function PopoverItem({ icon, iconColor, label, note, disabled, onClick }: Props) {
  return (
    <button
      type="button"
      className="flex min-h-10 w-full flex-none cursor-pointer items-center gap-2.75 rounded-lg border-none bg-transparent px-3 text-left font-family-inherit text-14 text-ink hover:enabled:bg-hover disabled:cursor-default disabled:text-subtle mobile:min-h-11"
      disabled={disabled}
      onClick={onClick}
    >
      {icon && (
        <span className="flex" style={iconColor ? { color: iconColor } : undefined}>
          <Icon name={icon} size={18} />
        </span>
      )}
      <span className="min-w-0 flex-1 truncate">{label}</span>
      {note && <span className="flex-none text-13 text-subtle">{note}</span>}
    </button>
  )
}
