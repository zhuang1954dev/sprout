import { MARKED, MENU_ITEM } from './menuKeys'

interface Props {
  name: string
  description: string
  selected: boolean
  onClick: () => void
}

/** 多選一的一張卡片：名稱與說明，目前的選項以主色標示；放在選單中可以用方向鍵選擇 */
export function OptionCard({ name, description, selected, onClick }: Props) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      {...MENU_ITEM}
      className={`flex w-full cursor-pointer flex-col items-start justify-start rounded-lg border px-3 py-2.25 text-left font-family-inherit leading-snug ${MARKED} ${
        selected ? 'border-accent bg-accent-soft text-accent-strong' : 'border-line bg-white text-ink hover:bg-hover'
      }`}
      onClick={onClick}
    >
      <span className="text-14 font-semibold">{name}</span>
      <span className="text-13 text-subtle">{description}</span>
    </button>
  )
}
