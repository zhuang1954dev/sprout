import type { ReactNode } from 'react'
import type { EditWay, PanelMode, PanelPosition } from '../../core/editWay'
import { BESIDE_SIDES, BESIDE_TITLE, DESKTOP_MODES, MOBILE_MODES, PANEL_MODE_TEXT, PANEL_POSITIONS } from '../../core/editWay'
import { Icon } from '../Icon'
import { isMobile } from '../mobile'
import { MARKED, MENU_ITEM } from '../page/menuKeys'
import { PhoneThumbnail, WayThumbnail } from './EditWaySample'

interface Props {
  way: EditWay
  /** 手機只有 mode */
  onChange: (way: Partial<EditWay>) => void
  /** 手機的「只有結果」不能打字，只在編輯中提供 */
  editing: boolean
  /** 提供面板在節點旁邊的卡片 */
  beside: boolean
}

const card = `${MARKED} flex w-full cursor-pointer items-center overflow-hidden border border-line bg-white p-0 text-left font-family-inherit text-ink hover:bg-hover aria-pressed:border-accent aria-pressed:bg-accent-soft aria-pressed:text-accent-strong aria-pressed:outline-1 aria-pressed:outline-accent`

/** 選擇編輯方式的卡片：電腦依面板位置分組，手機只有打字區與結果的排列；點一張就換好 */
export function EditWayCards({ way, onChange, editing, beside }: Props) {
  if (isMobile()) {
    return (
      <div className="flex flex-col gap-2">
        {MOBILE_MODES.filter((mode) => editing || mode !== 'render').map((mode) => (
          <PhoneCard key={mode} mode={mode} selected={mode === way.mode} onSelect={() => onChange({ mode })} />
        ))}
      </div>
    )
  }
  const option = (position: PanelPosition, mode: PanelMode, group: string, title: string) => (
    <button
      key={`${position}:${mode}`}
      type="button"
      {...MENU_ITEM}
      aria-label={`${group}，${title}`}
      aria-pressed={position === way.position && mode === way.mode}
      className={`${card} rounded-lg text-13 aria-pressed:font-semibold ${editing ? 'h-10.5' : 'h-12'}`}
      onClick={() => onChange({ position, mode })}
    >
      <span className="flex h-full flex-none items-center bg-sidebar">
        <WayThumbnail position={position} mode={mode} />
      </span>
      <span className="pl-2 leading-4.5 whitespace-pre">{title.replace('，', '，\n')}</span>
    </button>
  )
  return (
    <div className={`flex flex-col ${editing ? 'gap-1.5' : 'gap-2.25'}`}>
      {beside && <Group title={BESIDE_TITLE}>{BESIDE_SIDES.map(({ position, title }) => option(position, 'source', BESIDE_TITLE, title))}</Group>}
      {PANEL_POSITIONS.map(({ position, title }) => (
        <Group key={position} title={title}>
          {DESKTOP_MODES.map((mode) => option(position, mode, title, PANEL_MODE_TEXT[mode].title))}
        </Group>
      ))}
    </div>
  )
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div role="group" aria-label={title}>
      <div className="mb-1.25 text-13 font-semibold">{title}</div>
      <div className="grid grid-cols-2 gap-1.25">{children}</div>
    </div>
  )
}

function PhoneCard({ mode, selected, onSelect }: { mode: PanelMode; selected: boolean; onSelect: () => void }) {
  const { title, caption } = PANEL_MODE_TEXT[mode]
  return (
    <button type="button" {...MENU_ITEM} aria-pressed={selected} className={`${card} h-19 flex-none rounded-xl`} onClick={onSelect}>
      <span className="relative block h-full w-22.5 flex-none overflow-hidden">
        <PhoneThumbnail mode={mode} />
      </span>
      <span className="min-w-0 flex-1 pr-1 pl-2.75 leading-4.75">
        <span className="block text-14 font-semibold">{title}</span>
        <span className="block text-12 text-subtle">{caption}</span>
      </span>
      {selected && (
        <span className="pr-2.5">
          <Icon name="check" size={18} />
        </span>
      )}
    </button>
  )
}
