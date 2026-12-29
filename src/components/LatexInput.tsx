import { useImperativeHandle, useRef } from 'react'
import type { Ref } from 'react'
import type { LatexCommand } from '../core/latexCommands'
import type { ShortcutAction } from '../core/shortcuts'
import { comboFromEvent, matchAction } from '../core/shortcuts'
import { textareaTarget } from './latexTarget'
import { useShortcutKeys } from './shortcutKeys'
import { useLatexAssist } from './useLatexAssist'

export interface LatexInputHandle {
  focus: () => void
  /** 在游標位置插入指令的範本；有選取時取代選取的文字 */
  insert: (command: LatexCommand) => void
}

interface Props {
  ref: Ref<LatexInputHandle>
  value: string
  onChange: (value: string) => void
  /** 按下「公式小視窗」情境的快捷鍵 */
  onAction: (action: ShortcutAction) => void
  onEscape: () => void
}

/** 公式小視窗的 LaTeX 輸入框：全部內容都是公式 */
export function LatexInput({ ref, value, onChange, onAction, onEscape }: Props) {
  const keys = useShortcutKeys()
  const textarea = useRef<HTMLTextAreaElement>(null)
  const assist = useLatexAssist(
    () => textarea.current && textareaTarget(textarea.current, false),
    (text) => [0, text.length],
  )

  useImperativeHandle(ref, () => ({ focus: () => textarea.current?.focus(), insert: assist.insert }))

  return (
    <>
      <textarea
        ref={textarea}
        aria-label="LaTeX"
        autoFocus
        className="box-border min-h-14 w-full resize-y rounded-sm border border-line px-2 py-1.5 font-mono text-14"
        value={value}
        placeholder="輸入 LaTeX，例如 \frac{a}{b}"
        spellCheck={false}
        autoCapitalize="off"
        autoCorrect="off"
        onChange={(e) => {
          onChange(e.currentTarget.value)
          assist.onInput(e.nativeEvent as InputEvent)
        }}
        onSelect={assist.onSelect}
        onBlur={assist.close}
        onKeyDown={(e) => {
          if (assist.onKeyDown(e) || e.nativeEvent.isComposing) return
          if (e.key === 'Escape') {
            e.preventDefault()
            e.stopPropagation()
            onEscape()
            return
          }
          const action = matchAction(keys, 'formula', comboFromEvent(e.nativeEvent))
          if (!action) return
          e.preventDefault()
          onAction(action)
        }}
      />
      {assist.list}
    </>
  )
}
