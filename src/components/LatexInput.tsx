import { useEffect, useImperativeHandle, useLayoutEffect, useRef, useState } from 'react'
import type { KeyboardEvent, Ref } from 'react'
import { deleteBracketPair, typeBracket } from '../core/latexBrackets'
import type { LatexCommand } from '../core/latexCommands'
import { filterLatexCommands } from '../core/latexCommands'
import type { LatexQuery, TemplateFrame, TextEdit } from '../core/latexInput'
import { editBetween, framesAt, insertCommand, latexQueryAt, nextSlot, shiftFrames } from '../core/latexInput'
import type { ShortcutAction } from '../core/shortcuts'
import { comboFromEvent, matchAction } from '../core/shortcuts'
import { CompletionList } from './CompletionList'
import { useShortcutKeys } from './shortcutKeys'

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

interface Completion extends LatexQuery {
  commands: LatexCommand[]
  selected: number
}

/** 套用修改並保留瀏覽器的復原紀錄 */
function applyEdit(el: HTMLTextAreaElement, { from, to, insert, caret }: TextEdit) {
  el.focus()
  el.setSelectionRange(from, to)
  if (insert !== '') document.execCommand('insertText', false, insert)
  else if (from !== to) document.execCommand('delete')
  el.setSelectionRange(caret, caret)
}

/** LaTeX 輸入框：自動完成清單、插入範本與跳格、括號自動補上 */
export function LatexInput({ ref, value, onChange, onAction, onEscape }: Props) {
  const keys = useShortcutKeys()
  const textarea = useRef<HTMLTextAreaElement>(null)
  const [completion, setCompletion] = useState<Completion | null>(null)
  /** 按 Esc 關閉清單的指令位置；同一個指令繼續輸入時不再出現 */
  const dismissed = useRef<number | null>(null)
  const frames = useRef<TemplateFrame[]>([])
  /** 程式正在插入內容，不算使用者輸入 */
  const applying = useRef(false)
  /** Android 鍵盤打英文字母也算組字，按鍵名稱為 Unidentified */
  const virtualKey = useRef(false)

  const apply = (edit: TextEdit) => {
    const el = textarea.current
    if (!el) return
    applying.current = true
    applyEdit(el, edit)
    applying.current = false
    frames.current = framesAt(frames.current, el.selectionStart)
  }

  const choose = (command: LatexCommand, from: number, to: number) => {
    const el = textarea.current
    if (!el) return
    const { edit, frame } = insertCommand(el.value, from, to, command)
    setCompletion(null)
    apply(edit)
    if (frame) frames.current = [...frames.current, frame]
  }

  const accept = (command: LatexCommand) => {
    if (completion) choose(command, completion.start, completion.start + completion.prefix.length)
  }

  /** 依游標前的文字更新清單；canOpen 為 false 時只更新已經出現的清單 */
  const updateCompletion = (el: HTMLTextAreaElement, canOpen: boolean) => {
    const query = el.selectionStart === el.selectionEnd ? latexQueryAt(el.value, el.selectionStart) : null
    if (query?.start !== dismissed.current) dismissed.current = null
    setCompletion((current) => {
      if (!query || dismissed.current !== null) return null
      const open = current?.start === query.start
      if (open && current.prefix === query.prefix) return current
      if (!open && !canOpen) return null
      const commands = filterLatexCommands(query.prefix)
      return commands.length > 0 ? { ...query, commands, selected: 0 } : null
    })
  }

  useImperativeHandle(ref, () => ({
    focus: () => textarea.current?.focus(),
    insert: (command) => {
      const el = textarea.current
      if (el) choose(command, el.selectionStart, el.selectionEnd)
    },
  }))

  /** 括號補上、跳過與一起刪除；手機虛擬鍵盤的 keydown 沒有字元，所以在 beforeinput 處理 */
  const onBeforeInput = (e: InputEvent) => {
    const el = textarea.current
    if (!el || applying.current || e.isComposing || !e.cancelable) return
    const { selectionStart: from, selectionEnd: to } = el
    let edit: TextEdit | null = null
    if (e.inputType === 'insertText' && e.data?.length === 1) edit = typeBracket(el.value, from, to, e.data)
    else if (e.inputType === 'deleteContentBackward' && from === to) edit = deleteBracketPair(el.value, from)
    if (!edit) return
    e.preventDefault()
    setCompletion(null)
    apply(edit)
  }
  const beforeInput = useRef(onBeforeInput)
  useLayoutEffect(() => {
    beforeInput.current = onBeforeInput
  })
  useEffect(() => {
    const el = textarea.current
    if (!el) return
    const listener = (e: InputEvent) => beforeInput.current(e)
    el.addEventListener('beforeinput', listener)
    return () => el.removeEventListener('beforeinput', listener)
  }, [])

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    virtualKey.current = e.key === 'Unidentified'
    if (e.nativeEvent.isComposing) return
    if (e.key === 'Escape') {
      e.preventDefault()
      e.stopPropagation()
      if (completion) {
        dismissed.current = completion.start
        setCompletion(null)
      } else onEscape()
      return
    }
    const combo = comboFromEvent(e.nativeEvent)
    if (completion) {
      const { commands, selected } = completion
      const action = matchAction(keys, 'completion', combo)
      if (action) {
        e.preventDefault()
        if (action === 'acceptCompletion') accept(commands[selected])
        else {
          const step = action === 'nextCompletion' ? 1 : -1
          setCompletion({ ...completion, selected: (selected + step + commands.length) % commands.length })
        }
        return
      }
    }
    const el = e.currentTarget
    if (matchAction(keys, 'template', combo) === 'nextSlot') {
      const slot = nextSlot(frames.current, el.selectionEnd)
      if (slot !== null) {
        e.preventDefault()
        el.setSelectionRange(slot, slot)
        frames.current = framesAt(frames.current, slot)
        return
      }
    }
    const action = matchAction(keys, 'formula', combo)
    if (action) {
      e.preventDefault()
      onAction(action)
    }
  }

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
          const el = e.currentTarget
          const { inputType, isComposing } = e.nativeEvent as InputEvent
          frames.current = shiftFrames(frames.current, editBetween(value, el.value, el.selectionStart))
          onChange(el.value)
          if (applying.current) return
          frames.current = framesAt(frames.current, el.selectionStart)
          const typed = inputType === 'insertText' || inputType === 'insertCompositionText'
          if (isComposing && !virtualKey.current) setCompletion(null)
          else updateCompletion(el, typed)
        }}
        onSelect={(e) => {
          if (applying.current) return
          frames.current = framesAt(frames.current, e.currentTarget.selectionStart)
          updateCompletion(e.currentTarget, false)
        }}
        onBlur={() => setCompletion(null)}
        onKeyDown={onKeyDown}
      />
      {completion && (
        <CompletionList
          commands={completion.commands}
          selected={completion.selected}
          anchor={() => textarea.current?.getBoundingClientRect()}
          onChoose={accept}
        />
      )}
    </>
  )
}
