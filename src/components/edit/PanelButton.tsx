import { useEffect, useRef } from 'react'
import type { ReactNode } from 'react'
import type { IconName } from '../Icon'
import { Icon } from '../Icon'

interface Props {
  /** 圖示，或以公式字型顯示的符號 */
  icon: IconName | { symbol: string }
  label: string
  title?: string
  onClick: () => void
  /** 可以展開選項的按鈕目前是否展開；不能展開時省略 */
  expanded?: boolean
  /** 展開時不顯示箭頭 */
  plain?: boolean
  /** 二選一的按鈕目前是否選取 */
  pressed?: boolean
  /** 開關按鈕目前是否開啟；手機以底色標示 */
  checked?: boolean
  disabled?: boolean
  /** 變淡、不可使用，但仍可以點（onClick 說明原因） */
  unavailable?: boolean
  /** 以主色標示的動作 */
  accent?: boolean
  /** 面板較窄時（標題列為 @container）只留圖示 */
  iconWhenNarrow?: boolean
  /** 只在電腦顯示的內容（例如開關） */
  extra?: ReactNode
}

/** 按鈕的排列與大小；編輯方式的範例也使用 */
export const PANEL_BUTTON =
  'flex h-8 flex-none items-center gap-1 rounded-lg px-1.25 text-14 whitespace-nowrap mobile:h-12 mobile:flex-col mobile:justify-center mobile:gap-0.5 mobile:px-1.75 mobile:text-12 mobile:[&>svg]:size-4.5'

/** 編輯面板標題列與功能列的按鈕：電腦的圖示在文字左邊，手機在文字上方；按下後游標留在編輯區 */
export function PanelButton({ icon, label, title = label, onClick, expanded, plain, pressed, checked, disabled, unavailable, accent, iconWhenNarrow, extra }: Props) {
  const ref = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (expanded) ref.current?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [expanded])
  return (
    <button
      ref={ref}
      type="button"
      role={checked === undefined ? undefined : 'switch'}
      aria-checked={checked}
      aria-expanded={expanded}
      aria-pressed={pressed}
      aria-label={label}
      title={title}
      disabled={disabled}
      aria-disabled={unavailable || undefined}
      className={`${PANEL_BUTTON} cursor-pointer border-none font-family-inherit disabled:cursor-default disabled:text-faint ${
        expanded || pressed ? 'bg-accent-soft text-accent-strong' : unavailable ? 'bg-transparent text-faint' : `bg-transparent hover:enabled:bg-hover ${accent ? 'text-accent' : 'text-ink'}`
      } ${checked ? 'mobile:bg-accent-soft mobile:text-accent-strong' : ''} ${iconWhenNarrow ? 'min-[641px]:@max-[400px]:px-1' : ''}`}
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
    >
      {typeof icon === 'string' ? (
        <Icon name={icon} size={16} />
      ) : (
        <span className="font-serif leading-4.5 italic mobile:text-15">{icon.symbol}</span>
      )}
      <span className={`flex items-center gap-0.5 ${iconWhenNarrow ? 'min-[641px]:@max-[400px]:hidden' : ''}`}>
        <span className="max-w-18 truncate mobile:max-w-none">{label}</span>
        {expanded !== undefined && !plain && <Icon name={expanded ? 'chevronUp' : 'chevronDown'} size={12} />}
      </span>
      {extra}
    </button>
  )
}
