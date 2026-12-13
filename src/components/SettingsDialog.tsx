import { useState } from 'react'
import type { SettingsTab } from '../storage/settingsTab'
import { createSettingsTabStorage, SETTINGS_TABS } from '../storage/settingsTab'
import { AnimationSettings } from './AnimationSettings'
import { NoteTypeSettings } from './NoteTypeSettings'
import { PaletteSettings } from './PaletteSettings'
import { ShortcutSettings } from './ShortcutSettings'
import { panelBackdrop, panelHeader, panelHeading } from './ui'

const tabStorage = createSettingsTabStorage()

const TAB_LABELS: Record<SettingsTab, string> = {
  shortcuts: '快捷鍵',
  palette: '色票',
  noteTypes: '備註類型',
  animation: '動畫',
}

/** 設定：以頁籤切換各項設定，開啟時停在這台裝置上次使用的頁籤 */
export function SettingsDialog({ onClose }: { onClose: () => void }) {
  const [tab, setTab] = useState(() => tabStorage.get())

  const select = (next: SettingsTab) => {
    tabStorage.set(next)
    setTab(next)
  }

  return (
    <>
      <div className={`${panelBackdrop} bg-backdrop`} onClick={onClose} />
      <div
        className="fixed top-[calc(var(--app-top,0px)_+_--spacing(3))] left-1/2 z-21 flex max-h-[calc(var(--app-height,100vh)_-_--spacing(6))] w-[min(--spacing(120),calc(100vw_-_--spacing(6)))] -translate-x-1/2 flex-col rounded-lg border border-line bg-white text-ink shadow-panel"
        role="dialog"
        aria-label="設定"
      >
        <div className={`flex ${panelHeader}`}>
          <span className={panelHeading}>設定</span>
        </div>
        <div role="tablist" aria-label="設定項目" className="flex flex-none gap-1 border-b border-b-line-soft px-2.5">
          {SETTINGS_TABS.map((value) => (
            <button
              key={value}
              type="button"
              role="tab"
              aria-selected={tab === value}
              className="-mb-px cursor-pointer border-x-0 border-t-0 border-b-2 border-b-transparent bg-transparent px-3 py-2 font-family-inherit text-14 text-muted aria-selected:border-b-accent aria-selected:font-semibold aria-selected:text-ink mobile:min-h-11"
              onClick={() => select(value)}
            >
              {TAB_LABELS[value]}
            </button>
          ))}
        </div>
        {tab === 'shortcuts' && <ShortcutSettings onClose={onClose} />}
        {tab === 'palette' && <PaletteSettings onClose={onClose} />}
        {tab === 'noteTypes' && <NoteTypeSettings onClose={onClose} />}
        {tab === 'animation' && <AnimationSettings onClose={onClose} />}
      </div>
    </>
  )
}
