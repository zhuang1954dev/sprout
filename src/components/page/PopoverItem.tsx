import type { ReactNode } from 'react'
import { Icon } from '../Icon'
import type { IconName } from '../Icon'
import { MARKED, MENU_ITEM } from './menuKeys'

interface Props {
  icon?: IconName
  /** 圖示顏色；省略時同文字 */
  iconColor?: string
  /** 取代圖示的內容，例如頭像 */
  leading?: ReactNode
  label: string
  /** 滑鼠停留時的說明 */
  title?: string
  /** 右邊的說明，例如「目前位置」 */
  note?: string
  /** 按下後開啟另一頁或子選單：右邊顯示箭頭 */
  submenu?: boolean
  expanded?: boolean
  disabled?: boolean
  /** 目前的選項：以底色標示 */
  active?: boolean
  /** 選項多時每一列較矮 */
  dense?: boolean
  onClick: () => void
}

/** 小視窗中的一列選項 */
export function PopoverItem({ icon, iconColor, leading, label, title, note, submenu, expanded, disabled, active, dense, onClick }: Props) {
  return (
    <button
      type="button"
      {...MENU_ITEM}
      className={`flex ${MARKED} ${dense ? 'min-h-9' : 'min-h-10'} w-full flex-none cursor-pointer items-center gap-2.75 rounded-lg border-none px-3 text-left font-family-inherit text-14 ${
        active ? 'bg-accent-soft text-accent-strong' : 'bg-transparent text-ink hover:enabled:bg-hover'
      } disabled:cursor-default disabled:text-subtle mobile:min-h-11`}
      aria-current={active || undefined}
      aria-expanded={expanded}
      title={title}
      disabled={disabled}
      onClick={onClick}
    >
      {icon && (
        <span className="flex" style={iconColor ? { color: iconColor } : undefined}>
          <Icon name={icon} size={18} />
        </span>
      )}
      {leading}
      <span className="min-w-0 flex-1 truncate">{label}</span>
      {note && <span className="max-w-3/5 flex-none truncate text-13 text-subtle">{note}</span>}
      {submenu && (
        <span className="flex flex-none text-subtle">
          <Icon name="chevronRight" size={16} />
        </span>
      )}
    </button>
  )
}
