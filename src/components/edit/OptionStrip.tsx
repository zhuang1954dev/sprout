import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { comboFromEvent, matchAction } from '../../core/shortcuts'
import { registerEscapeLayer } from '../editorBridge'
import { useShortcutStore } from '../shortcutKeys'
import { isTextInput } from '../useShortcuts'

export interface PanelOption {
  label: string
  /** 選項下方的小字 */
  caption?: string
  title?: string
  /** 目前的選項；動作類的選項沒有 */
  selected?: boolean
  run: () => void
}

interface Props {
  label: string
  /** 每一組一列 */
  groups: PanelOption[][]
  /** 以快捷鍵展開：一開始就標示目前的選項 */
  byKey: boolean
  onClose: () => void
  className?: string
}

/** 編輯區與它所在的面板以外的輸入框（例如搜尋）不受展開的選項影響 */
const inOtherInput = (target: EventTarget | null) =>
  isTextInput(target) && !(target as Element).closest('[data-panel="edit"], .mind-editor')

/** 展開在編輯面板標題列下方或底部那一列上方的選項：佔用面板的高度，不蓋住內容；按鍵依「編輯選單」情境，Esc 只收起選項 */
export function OptionStrip({ label, groups, byKey, onClose, className = '' }: Props) {
  const shortcuts = useShortcutStore()
  const options = groups.flat()
  const current = Math.max(0, options.findIndex((option) => option.selected))
  const [marked, setMarked] = useState<number | null>(byKey ? current : null)

  const choose = (option: PanelOption) => {
    onClose()
    option.run()
  }
  const onKey = (e: KeyboardEvent) => {
    if (e.isComposing || inOtherInput(e.target)) return
    const action = matchAction(shortcuts.getState(), 'editMenu', comboFromEvent(e))
    if (!action) return
    e.preventDefault()
    e.stopImmediatePropagation()
    if (marked === null) setMarked(current)
    else if (action === 'runOption') choose(options[marked])
    else setMarked((marked + (action === 'nextOption' ? 1 : -1) + options.length) % options.length)
  }
  const latest = useRef({ onKey, onClose })
  useLayoutEffect(() => {
    latest.current = { onKey, onClose }
  })
  useEffect(() => {
    const listener = (e: KeyboardEvent) => latest.current.onKey(e)
    window.addEventListener('keydown', listener, true)
    const unregister = registerEscapeLayer(() => latest.current.onClose())
    return () => {
      window.removeEventListener('keydown', listener, true)
      unregister()
    }
  }, [])

  return (
    <div role="group" aria-label={label} className={`flex max-h-40 flex-none flex-col gap-3 overflow-y-auto bg-tile px-2.5 py-2 ${className}`}>
      {groups.map((group, row) => (
        <div key={row} className="flex flex-wrap gap-1.5">
          {group.map((option, column) => {
            const on = marked !== null && options[marked] === option
            return (
              <button
                key={column}
                type="button"
                aria-pressed={option.selected}
                data-marked={on || undefined}
                title={option.title ?? option.label}
                className="flex min-h-7.5 cursor-pointer flex-col items-start justify-center rounded-lg border border-line bg-white px-2.75 py-0.75 font-family-inherit text-14 text-ink hover:bg-hover data-marked:outline-2 data-marked:outline-accent aria-pressed:border-accent aria-pressed:bg-accent-soft aria-pressed:text-accent-strong"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => choose(option)}
              >
                {option.label}
                {option.caption && <span className="text-12 text-subtle">{option.caption}</span>}
              </button>
            )
          })}
        </div>
      ))}
    </div>
  )
}
