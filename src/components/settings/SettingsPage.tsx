import { useLayoutEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import type { EditWay } from '../../core/editWay'
import type { SettingsGroup, SettingsSection } from '../../core/settingsSections'
import { sectionAt, SETTINGS_GROUPS, SETTINGS_SECTIONS } from '../../core/settingsSections'
import { SHORTCUT_CATEGORIES } from '../../core/shortcuts'
import { formatVersion } from '../../core/version'
import { createSettingsPositionStorage } from '../../storage/settingsPosition'
import { EditWayPage } from '../editWay/EditWayPage'
import { FullPage } from '../page/FullPage'
import { NoteTypeSettings } from './NoteTypeSettings'
import { PaletteSettings } from './PaletteSettings'
import { ShortcutSettings } from './ShortcutSettings'
import { ViewSettings } from './ViewSettings'

const positionStorage = createSettingsPositionStorage()
const VERSION = formatVersion(__COMMIT__, new Date(__BUILD_TIME__))
/** 段落開頭離頂端這個距離以內，就算已經看到該段 */
const REACHED = 24
/** 捲動停止後才寫入上次看的段落 */
const SAVE_DELAY = 200

const navItem =
  'flex min-h-10 w-full cursor-pointer items-center rounded-lg border-none bg-transparent px-3 text-left font-family-inherit text-14 text-ink hover:bg-hover aria-[current=true]:bg-accent-soft aria-[current=true]:font-semibold aria-[current=true]:text-accent-strong'

interface Props {
  editWay: EditWay
  onEditWayChange: (patch: Partial<EditWay>) => void
  onBack: () => void
}

/** 設定整頁：所有段落由上往下列出；打開時直接到這台裝置上次看的段落 */
export function SettingsPage({ editWay, onEditWayChange, onBack }: Props) {
  const scroller = useRef<HTMLDivElement>(null)
  const sections = useRef(new Map<SettingsSection, HTMLElement>())
  const saving = useRef<{ timer: ReturnType<typeof setTimeout>; id: SettingsSection } | null>(null)
  /** 「編輯方式」的卡片頁，關閉後回到設定 */
  const [choosingWay, setChoosingWay] = useState(false)
  const [current, setCurrent] = useState(() => positionStorage.get())
  const group = SETTINGS_GROUPS.find(({ sections }) => sections.some(({ id }) => id === current))!

  const go = (id: SettingsSection) => {
    const section = sections.current.get(id)
    if (section) scroller.current!.scrollTop = section.offsetTop
    setCurrent(id)
    positionStorage.set(id)
  }

  useLayoutEffect(() => {
    const section = sections.current.get(positionStorage.get())
    if (section) scroller.current!.scrollTop = section.offsetTop
    return () => {
      // 捲動後馬上離開時，立即寫入還沒儲存的段落
      if (!saving.current) return
      clearTimeout(saving.current.timer)
      positionStorage.set(saving.current.id)
      saving.current = null
    }
  }, [])

  const onScroll = () => {
    const tops = SETTINGS_SECTIONS.map((id) => ({ id, top: sections.current.get(id)!.offsetTop }))
    const next = sectionAt(tops, scroller.current!.scrollTop + REACHED)!
    setCurrent(next)
    if (saving.current) clearTimeout(saving.current.timer)
    const save = () => {
      positionStorage.set(next)
      saving.current = null
    }
    saving.current = { timer: setTimeout(save, SAVE_DELAY), id: next }
  }

  /** 最後一段至少佔滿一個畫面，點最後的分類時也能捲到最上面 */
  const section = (id: SettingsSection, children: ReactNode, className = '') => (
    <section
      key={id}
      ref={(element) => {
        if (element) sections.current.set(id, element)
        else sections.current.delete(id)
      }}
      className={className}
    >
      {children}
    </section>
  )

  return (
    <>
      <div className="contents" inert={choosingWay}>
        <FullPage title="設定" onBack={onBack}>
          <div className="flex min-h-0 flex-1 mobile:flex-col">
            <SideNav current={current} onSelect={go} />
            <TopNav group={group} current={current} onSelect={go} />
            <div ref={scroller} className="relative min-h-0 flex-1 overflow-y-auto" onScroll={onScroll}>
              <div className="box-border h-full w-170 max-w-full px-6 mobile:w-auto mobile:px-3">
                {section('view', <ViewSettings editWay={editWay} onOpenEditWay={() => setChoosingWay(true)} />)}
                <ShortcutSettings categories={SHORTCUT_CATEGORIES} wrap={(category, children) => section(`shortcuts.${category}`, children)} />
                {section('palette', <PaletteSettings />)}
                {section(
                  'noteTypes',
                  <>
                    <NoteTypeSettings />
                    <p className="my-6.5 text-center text-13 text-subtle select-text">{VERSION}</p>
                  </>,
                  'min-h-full',
                )}
              </div>
            </div>
          </div>
        </FullPage>
      </div>
      {choosingWay && <EditWayPage way={editWay} onChange={onEditWayChange} onBack={() => setChoosingWay(false)} />}
    </>
  )
}

interface NavProps {
  current: SettingsSection
  onSelect: (id: SettingsSection) => void
}

/** 電腦：左邊的分類，快捷鍵下面一直列出小分類 */
function SideNav({ current, onSelect }: NavProps) {
  return (
    <nav aria-label="設定分類" className="box-border w-55 flex-none overflow-y-auto px-3 py-4 mobile:hidden">
      {SETTINGS_GROUPS.map((group) => (
        <div key={group.id}>
          <button type="button" className={navItem} aria-current={group.sections.length === 1 && group.sections[0].id === current} onClick={() => onSelect(group.sections[0].id)}>
            {group.label}
          </button>
          {group.sections.length > 1 &&
            group.sections.map(({ id, label }) => (
              <button key={id} type="button" className={`${navItem} pl-7`} aria-current={id === current} onClick={() => onSelect(id)}>
                {label}
              </button>
            ))}
        </div>
      ))}
    </nav>
  )
}

/** 手機：上方的分類；到有小分類的段落時，下面多一列小分類 */
function TopNav({ group, current, onSelect }: NavProps & { group: SettingsGroup }) {
  const subNav = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    subNav.current?.querySelector('[aria-current=true]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [current])
  return (
    <nav aria-label="設定分類" className="hidden flex-none mobile:block">
      <div className="flex gap-1.5 overflow-x-auto px-3 pt-3 pb-1">
        {SETTINGS_GROUPS.map((item) => (
          <button
            key={item.id}
            type="button"
            aria-current={item === group}
            className="min-h-10 flex-none cursor-pointer rounded-lg border border-line bg-white px-2.75 font-family-inherit text-14 text-ink aria-[current=true]:border-accent-soft aria-[current=true]:bg-accent-soft aria-[current=true]:font-semibold aria-[current=true]:text-accent-strong"
            onClick={() => onSelect(item.sections[0].id)}
          >
            {item.label}
          </button>
        ))}
      </div>
      {group.sections.length > 1 && (
        <div ref={subNav} className="flex gap-4.5 overflow-x-auto border-b border-b-line px-3.5">
          {group.sections.map(({ id, label }) => (
            <button
              key={id}
              type="button"
              aria-current={id === current}
              className="min-h-10 flex-none cursor-pointer border-0 border-b-2 border-b-transparent bg-transparent px-0.5 font-family-inherit text-14 text-subtle aria-[current=true]:border-b-accent aria-[current=true]:font-semibold aria-[current=true]:text-ink"
              onClick={() => onSelect(id)}
            >
              {label}
            </button>
          ))}
        </div>
      )}
    </nav>
  )
}
