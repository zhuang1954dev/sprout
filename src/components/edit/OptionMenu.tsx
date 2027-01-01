import { MARKED, MENU_ITEM } from '../page/menuKeys'
import { DropMenu } from './DropMenu'
import type { PanelOption } from './useOptionKeys'

interface Props {
  label: string
  options: PanelOption[]
  /** 按下的按鈕；選單在它的正下方 */
  anchor: () => Element | null | undefined
  onClose: () => void
}

/** 電腦的功能列選項：在按鈕正下方展開，選一個就收起 */
export function OptionMenu({ label, options, anchor, onClose }: Props) {
  return (
    <DropMenu label={label} anchor={anchor} onClose={onClose} className="flex min-w-52 flex-col p-1.5">
      {options.map((option, index) => (
        <button
          key={index}
          type="button"
          aria-pressed={option.selected}
          {...MENU_ITEM}
          title={option.title ?? option.label}
          className={`${MARKED} flex flex-none cursor-pointer flex-col items-start rounded-lg border-none bg-transparent px-2.5 py-1.75 text-left font-family-inherit text-14 text-ink hover:bg-hover aria-pressed:bg-accent-soft aria-pressed:text-accent-strong`}
          onClick={() => {
            onClose()
            option.run()
          }}
        >
          {option.label}
          {option.caption && <span className="text-12 text-subtle">{option.caption}</span>}
        </button>
      ))}
    </DropMenu>
  )
}
