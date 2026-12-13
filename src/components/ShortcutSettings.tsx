import { useEffect, useState } from 'react'
import type { BindingCheck, ShortcutAction, ShortcutContext } from '../core/shortcuts'
import { bindingsOf, CONTEXT_LABELS, comboFromEvent, definitionOf, isCustomized, SHORTCUTS } from '../core/shortcuts'
import { comboLabel, IS_MAC, useShortcutKeys, useShortcutStore } from './shortcutKeys'
import { showToast } from './toast'
import { panelButton } from './ui'

const CONTEXTS: ShortcutContext[] = ['node', 'target', 'editing', 'formula']

const keyChip =
  'inline-flex h-6.5 items-center gap-0.5 rounded-sm border border-line bg-tile pl-2 font-mono text-13 text-ink mobile:h-8'
const chipRemove =
  'flex size-4.5 cursor-pointer items-center justify-center rounded-xs border-none bg-transparent p-0 font-inherit text-14 text-faint hover:bg-hover mobile:size-6'
const addButton =
  'flex size-6.5 cursor-pointer items-center justify-center rounded-sm border border-dashed border-line bg-white p-0 font-inherit text-16 text-subtle hover:bg-hover mobile:size-8'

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

/** 設定視窗的「快捷鍵」頁籤：修改立即生效 */
export function ShortcutSettings({ onClose }: { onClose: () => void }) {
  const store = useShortcutStore()
  const settings = useShortcutKeys()
  const [recording, setRecording] = useState<ShortcutAction | null>(null)

  useEffect(() => {
    // 視窗開著時，按鍵不觸發畫布的快捷鍵
    const onKeyDown = (e: KeyboardEvent) => {
      e.stopImmediatePropagation()
      if (recording === null) {
        if (e.key === 'Escape') onClose()
        return
      }
      e.preventDefault()
      if (e.key === 'Escape') {
        setRecording(null)
        return
      }
      const combo = comboFromEvent(e)
      if (combo === null) return
      setRecording(null)
      const check = store.add(recording, combo)
      if (!check.ok) {
        const message = rejectMessage(check, combo)
        if (message) showToast(message)
      }
    }
    window.addEventListener('keydown', onKeyDown, true)
    return () => window.removeEventListener('keydown', onKeyDown, true)
  }, [recording, store, onClose])

  return (
    <>
      <div className="min-h-0 flex-1 overflow-y-auto px-3.5 pb-2">
        {CONTEXTS.map((context) => (
          <section key={context}>
            <h3 className="mt-3 mb-1 text-12 font-semibold text-subtle">{CONTEXT_LABELS[context]}</h3>
            {SHORTCUTS.filter((s) => s.context === context).map(({ action, label }) => {
              const combos = bindingsOf(settings, action)
              return (
                <div key={action} className="flex min-h-10 items-center gap-2 border-t border-t-divider py-1 mobile:min-h-12">
                  <span className="flex-1 text-14">{label}</span>
                  <span className="flex flex-wrap items-center justify-end gap-1">
                    {isCustomized(settings, action) && (
                      <button
                        type="button"
                        className="cursor-pointer border-none bg-transparent px-0.5 font-inherit text-12 text-accent mobile:min-h-8"
                        onClick={() => store.reset(action)}
                      >
                        恢復預設
                      </button>
                    )}
                    {combos.length === 0 && <span className="text-13 text-faint">無</span>}
                    {combos.map((combo) => (
                      <span key={combo} className={keyChip}>
                        {comboLabel(combo)}
                        <button
                          type="button"
                          className={chipRemove}
                          aria-label={`移除 ${comboLabel(combo)}`}
                          onClick={() => store.remove(action, combo)}
                        >
                          ×
                        </button>
                      </span>
                    ))}
                    {recording === action ? (
                      <button
                        type="button"
                        className="inline-flex h-6.5 cursor-pointer items-center rounded-sm border border-accent bg-accent-soft px-2 font-inherit text-13 text-accent mobile:h-8"
                        onClick={() => setRecording(null)}
                      >
                        請按下組合鍵…
                      </button>
                    ) : (
                      <button
                        type="button"
                        className={addButton}
                        aria-label={`新增「${label}」的快捷鍵`}
                        onClick={() => setRecording(action)}
                      >
                        +
                      </button>
                    )}
                  </span>
                </div>
              )
            })}
          </section>
        ))}
        <p className="mt-2 mb-0 text-12 text-muted">
          Esc 固定用於結束編輯、取消與關閉；{IS_MAC ? '⌘' : 'Ctrl'}+C／X／V 固定為複製、剪下、貼上。
        </p>
      </div>
      <div className="flex justify-between gap-1.5 border-t border-t-line-soft px-3.5 py-2.5">
        <button type="button" className={panelButton} onClick={() => store.resetAll()}>
          全部恢復預設
        </button>
        <button
          type="button"
          className="cursor-pointer rounded-sm border border-accent bg-accent px-3.5 py-1 font-inherit text-13 text-white mobile:min-h-10"
          onClick={onClose}
        >
          完成
        </button>
      </div>
    </>
  )
}
