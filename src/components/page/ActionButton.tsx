import type { Ref } from 'react'
import { Icon } from '../Icon'
import type { IconName } from '../Icon'

interface Props {
  /** 省略時只有文字 */
  icon?: IconName
  label: string
  /** 手機顯示的較短文字 */
  shortLabel?: string
  onClick: () => void
  ref?: Ref<HTMLButtonElement>
  /** 滑鼠停留時的說明；省略時同 label */
  title?: string
  /** icon：只有圖示；iconNarrow：只有圖示，手機較窄；iconOnMobile：手機只有圖示；iconOnMedium：視窗較窄時只有圖示，手機照常顯示文字；iconOnSmall：視窗較窄與手機都只有圖示；stack：圖示在文字上方（手機底部的動作列）；tab：面板標題列的分組，標題列（@container）較窄時只有圖示 */
  layout?: 'row' | 'icon' | 'iconNarrow' | 'iconOnMobile' | 'iconOnMedium' | 'iconOnSmall' | 'stack' | 'tab'
  /** 目前開啟或套用中：以底色標示 */
  active?: boolean
  /** 開關按鈕目前是否開啟 */
  pressed?: boolean
  /** 主要的動作：主色底 */
  primary?: boolean
  /** 右上角的小圓點 */
  dot?: boolean
  expanded?: boolean
  disabled?: boolean
}

const base =
  'relative flex cursor-pointer items-center whitespace-nowrap rounded-lg border-none font-family-inherit disabled:cursor-default disabled:text-faint'
const row = 'h-9 flex-none gap-1.75 px-2.75 text-14'
const LAYOUTS = {
  row,
  icon: 'size-9 flex-none justify-center p-0 mobile:size-11',
  iconNarrow: 'size-9 flex-none justify-center p-0 mobile:h-11',
  iconOnMobile: `${row} mobile:size-11 mobile:justify-center mobile:p-0`,
  iconOnMedium: `${row} min-[641px]:max-[900px]:w-9 min-[641px]:max-[900px]:justify-center min-[641px]:max-[900px]:p-0`,
  iconOnSmall: `${row} max-[900px]:w-9 max-[900px]:justify-center max-[900px]:p-0 mobile:h-11`,
  tab: 'h-8.5 flex-none gap-1.25 px-2.25 text-14 mobile:h-9 mobile:px-1.75',
  stack: `${row} mobile:h-13.5 mobile:min-w-0 mobile:flex-1 mobile:flex-col mobile:justify-center mobile:gap-0.5 mobile:px-0 mobile:text-12`,
}

const HIDE_LABEL: Partial<Record<NonNullable<Props['layout']>, string>> = {
  iconOnMobile: 'mobile:hidden',
  iconOnMedium: 'min-[641px]:max-[900px]:hidden',
  iconOnSmall: 'max-[900px]:hidden',
  tab: 'min-[641px]:@max-[378px]:hidden',
}

/** 整頁與動作列的按鈕：圖示加文字 */
export function ActionButton({ icon, label, shortLabel, onClick, ref, title = label, layout = 'row', active, pressed, primary, dot, expanded, disabled }: Props) {
  const tone = primary
    ? 'bg-accent font-semibold text-white disabled:text-white disabled:opacity-50'
    : active || pressed
      ? 'bg-accent-soft font-semibold text-accent-strong'
      : 'bg-transparent text-ink hover:enabled:bg-hover'
  return (
    <button
      ref={ref}
      type="button"
      aria-label={label}
      aria-pressed={pressed}
      aria-expanded={expanded}
      title={title}
      disabled={disabled}
      className={`${base} ${LAYOUTS[layout]} ${tone}`}
      onClick={onClick}
    >
      {icon && <Icon name={icon} size={18} />}
      {layout !== 'icon' && layout !== 'iconNarrow' && <span className={HIDE_LABEL[layout] ?? (shortLabel ? 'mobile:hidden' : '')}>{label}</span>}
      {shortLabel && <span className="hidden mobile:inline">{shortLabel}</span>}
      {dot && <span className="absolute top-1.25 right-1.25 size-1.75 rounded-full bg-accent" />}
    </button>
  )
}
