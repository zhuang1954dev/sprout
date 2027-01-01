import { isMobile } from '../mobile'
import { Fragment, useState } from 'react'
import type { ReactNode } from 'react'
import type { BindingCheck, ShortcutAction, ShortcutCategory, ShortcutContext } from '../../core/shortcuts'
import {
  bindingsOf,
  CATEGORY_LABELS,
  CONTEXT_LABELS,
  comboFromEvent,
  definitionOf,
  isCustomized,
  SHORTCUTS,
} from '../../core/shortcuts'
import { comboLabel, IS_MAC, useShortcutKeys, useShortcutStore } from '../shortcutKeys'
import { showToast } from '../toast'
import { useOverlay } from '../page/overlays'
import { settingButton, SettingRow, SettingsCard } from './fields'

const CONTEXTS: ShortcutContext[] = ['node', 'target', 'editing', 'editMenu', 'completion', 'template']

const keyChip = 'inline-flex min-h-7.5 items-center rounded-lg border border-line bg-white pl-2.5 text-13 text-ink mobile:min-h-10'
const chipRemove =
  'flex h-7.5 w-6 cursor-pointer items-center justify-center rounded-lg border-none bg-transparent p-0 font-inherit text-14 text-subtle hover:bg-hover mobile:h-10 mobile:w-8'

function rejectMessage(check: Exclude<BindingCheck, { ok: true }>, combo: string): string | null {
  switch (check.reason) {
    case 'conflict':
      return `${comboLabel(combo)} 已被「${definitionOf(check.action).label}」使用`
    case 'reserved':
      return `${comboLabel(combo)} 固定用於複製、剪下、貼上，不能設定`
    case 'typing':
      return `${comboLabel(combo)} 會影響打字，請加上 ${IS_MAC ? '⌘ 或 ⌥' : 'Ctrl 或 Alt'}`
    case 'duplicate':
      return null
  }
}

interface Props {
  categories: readonly ShortcutCategory[]
  /** 包住一個小分類，讓設定頁知道它的位置 */
  wrap: (category: ShortcutCategory, children: ReactNode) => ReactNode
}

/** 設定頁的「快捷鍵」段：依小分類由上往下列出，小分類內依情境分區塊；修改立即生效 */
export function ShortcutSettings({ categories, wrap }: Props) {
  const store = useShortcutStore()
  const settings = useShortcutKeys()
  const [recording, setRecording] = useState<ShortcutAction | null>(null)

  const record = (e: KeyboardEvent) => {
    e.preventDefault()
    if (e.key === 'Escape') {
      setRecording(null)
      return
    }
    const combo = comboFromEvent(e)
    if (combo === null || recording === null) return
    setRecording(null)
    const check = store.add(recording, combo)
    const message = check.ok ? null : rejectMessage(check, combo)
    if (message) showToast(message)
  }
  useOverlay({ close: () => setRecording(null), onKey: record }, recording !== null)

  const keys = (action: ShortcutAction, label: string) => {
    const combos = bindingsOf(settings, action)
    return (
      <span className="flex flex-wrap items-center justify-end gap-2">
        {isCustomized(settings, action) && (
          <button
            type="button"
            className="cursor-pointer border-none bg-transparent px-0.5 font-inherit text-12 text-accent mobile:min-h-10"
            onClick={() => store.reset(action)}
          >
            恢復預設
          </button>
        )}
        {combos.length === 0 && <span className="text-13 text-subtle">無</span>}
        {combos.map((combo) => (
          <span key={combo} className={keyChip}>
            {comboLabel(combo)}
            <button type="button" className={chipRemove} aria-label={`移除 ${comboLabel(combo)}`} onClick={() => store.remove(action, combo)}>
              ×
            </button>
          </span>
        ))}
        {recording === action ? (
          <button type="button" className={`${settingButton} border-accent! bg-accent-soft! text-accent!`} onClick={() => setRecording(null)}>
            請按下組合鍵…
          </button>
        ) : (
          <button type="button" className={`${settingButton} mobile:min-w-10`} aria-label={`新增「${label}」的快捷鍵`} onClick={() => setRecording(action)}>
            ＋
          </button>
        )}
      </span>
    )
  }

  return (
    <>
      {categories.map((category) => {
        const actions = SHORTCUTS.filter((s) => s.category === category && !(s.desktopOnly && isMobile()))
        return (
          <Fragment key={category}>
            {wrap(
              category,
              <>
                <h2 className="m-0 pt-5 text-14 font-semibold">{`快捷鍵 · ${CATEGORY_LABELS[category]}`}</h2>
                {CONTEXTS.filter((context) => actions.some((s) => s.context === context)).map((context) => (
                  <SettingsCard key={context} note={CONTEXT_LABELS[context]}>
                    {actions
                      .filter((s) => s.context === context)
                      .map(({ action, label }) => (
                        <SettingRow key={action} label={label}>
                          {keys(action, label)}
                        </SettingRow>
                      ))}
                  </SettingsCard>
                ))}
              </>,
            )}
          </Fragment>
        )
      })}
      <div className="flex items-center gap-3 pt-2.5">
        <p className="m-0 min-w-0 flex-1 text-13 text-subtle">
          Esc 固定用於結束編輯、取消與關閉；{IS_MAC ? '⌘' : 'Ctrl'}+C／X／V 固定為複製、剪下、貼上。
        </p>
        <button type="button" className={settingButton} onClick={() => store.resetAll()}>
          全部恢復預設
        </button>
      </div>
    </>
  )
}
