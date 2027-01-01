import { useRef } from 'react'
import { MARKED, MENU_ITEM } from '../page/menuKeys'
import type { PanelOption } from './useOptionKeys'
import { useOptionKeys } from './useOptionKeys'

interface Props {
  label: string
  /** 每一組一列 */
  groups: PanelOption[][]
  onClose: () => void
  className?: string
}

/** 展開在編輯面板標題列下方，或手機功能列上方的選項：佔用面板的高度，不蓋住內容；按鍵依「選單」情境，Esc 只收起選項 */
export function OptionStrip({ label, groups, onClose, className = '' }: Props) {
  const strip = useRef<HTMLDivElement>(null)
  useOptionKeys(strip, onClose)

  const choose = (option: PanelOption) => {
    onClose()
    option.run()
  }

  return (
    <div ref={strip} role="group" aria-label={label} className={`flex max-h-40 flex-none flex-col gap-3 overflow-y-auto bg-tile px-2.5 py-2 ${className}`}>
      {groups.map((group, row) => (
        <div key={row} className="flex flex-wrap gap-1.5">
          {group.map((option, column) => (
            <button
              key={column}
              type="button"
              aria-pressed={option.selected}
              {...MENU_ITEM}
              title={option.title ?? option.label}
              className={`${MARKED} flex min-h-7.5 cursor-pointer flex-col items-start justify-center rounded-lg border border-line bg-white px-2.75 py-0.75 font-family-inherit text-14 text-ink hover:bg-hover aria-pressed:border-accent aria-pressed:bg-accent-soft aria-pressed:text-accent-strong`}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => choose(option)}
            >
              {option.label}
              {option.caption && <span className="text-12 text-subtle">{option.caption}</span>}
            </button>
          ))}
        </div>
      ))}
    </div>
  )
}
