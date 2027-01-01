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
  /** 以主色標示的動作 */
  accent?: boolean
  /** 面板較窄時（標題列為 @container）：tight 縮小間距並省略箭頭；icon 只留圖示 */
  narrow?: 'tight' | 'icon'
  /** 只在電腦顯示的內容（例如開關） */
  extra?: ReactNode
}

const NARROW = {
  tight: 'min-[641px]:@max-[400px]:gap-0.5 min-[641px]:@max-[400px]:px-1',
  icon: 'min-[641px]:@max-[400px]:px-1',
}

/** 編輯面板標題列與功能列的按鈕：電腦的圖示在文字左邊，手機在文字上方；按下後游標留在編輯區 */
export function PanelButton({ icon, label, title = label, onClick, expanded, plain, pressed, checked, disabled, accent, narrow, extra }: Props) {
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
      className={`flex h-8 flex-none cursor-pointer items-center gap-1 rounded-lg border-none px-1.25 font-family-inherit text-14 whitespace-nowrap disabled:cursor-default disabled:text-faint mobile:h-12 mobile:flex-col mobile:justify-center mobile:gap-0.5 mobile:px-1.75 mobile:text-12 mobile:[&>svg]:size-4.5 ${
        expanded || pressed ? 'bg-accent-soft text-accent-strong' : `bg-transparent hover:enabled:bg-hover ${accent ? 'text-accent' : 'text-ink'}`
      } ${checked ? 'mobile:bg-accent-soft mobile:text-accent-strong' : ''} ${narrow ? NARROW[narrow] : ''}`}
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
    >
      {typeof icon === 'string' ? (
        <Icon name={icon} size={16} />
      ) : (
        <span className="font-serif leading-4.5 italic mobile:text-15">{icon.symbol}</span>
      )}
      <span className={`flex items-center gap-0.5 ${narrow === 'icon' ? 'min-[641px]:@max-[400px]:hidden' : ''}`}>
        <span className="max-w-18 truncate mobile:max-w-none">{label}</span>
        {expanded !== undefined && !plain && (
          <span className={narrow ? 'flex min-[641px]:@max-[400px]:hidden' : 'flex'}>
            <Icon name={expanded ? 'chevronUp' : 'chevronDown'} size={12} />
          </span>
        )}
      </span>
      {extra}
    </button>
  )
}
