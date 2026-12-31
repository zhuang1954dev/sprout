import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { KeyboardEvent, ReactNode } from 'react'
import type { EditKind } from '../core/editStep'
import type { LatexCommand } from '../core/latexCommands'
import { filterLatexCommands } from '../core/latexCommands'
import { deleteBracketPairIn, deleteEmptyFormula, typeBracketIn, typeDollar } from '../core/latexContext'
import type { LatexQuery, TemplateFrame, TextEdit } from '../core/latexInput'
import { editBetween, framesAt, insertCommand, latexQueryAt, nextSlot, shiftFrames } from '../core/latexInput'
import { insertUrlAt } from '../core/linkSyntax'
import { comboFromEvent, matchAction } from '../core/shortcuts'
import { CompletionList } from './CompletionList'
import type { LatexTarget } from './latexTarget'
import { useShortcutKeys } from './shortcutKeys'

interface Completion extends LatexQuery {
  commands: LatexCommand[]
  selected: number
}

export interface LatexAssist {
  /** 自動完成清單；沒有出現時為 null */
  list: ReactNode
  /** 先於其他按鍵處理；回傳 true 表示已處理 */
  onKeyDown: (e: KeyboardEvent) => boolean
  /** 輸入之後呼叫 */
  onInput: (e: InputEvent) => void
  /** 游標移動之後呼叫 */
  onSelect: () => void
  /** 清單出現時關閉它，回傳 true；沒有出現時回傳 false */
  dismiss: () => boolean
  close: () => void
  /** 在游標位置插入指令的範本；有選取時取代選取的文字 */
  insert: (command: LatexCommand) => void
  /** 插入網址的語法 `[]()` 並依序填寫；已經在連結裡時只取得焦點 */
  insertUrl: () => void
  /** 游標在剛插入的網址語法裡 */
  inUrl: () => boolean
  /** 游標移到下一格；沒有在範本裡時回傳 false */
  nextSlot: () => boolean
}

/** 編輯器只建立一次，由輸入輔助執行的動作經過這裡，使用最新的輔助 */
export function createAssistLink() {
  let latest: LatexAssist | null = null
  return {
    set(assist: LatexAssist) {
      latest = assist
    },
    actions: {
      insertLatex: (command: LatexCommand) => latest?.insert(command),
      insertUrl: () => latest?.insertUrl(),
      inUrl: () => latest?.inUrl() ?? false,
      nextSlot: () => void latest?.nextSlot(),
    },
  }
}

/**
 * 輸入 LaTeX 與網址的輔助：自動完成清單、插入範本與跳格、括號自動補上。
 * getTarget 回傳輸入的地方；regionAt 回傳游標所在公式的範圍，不在公式內時為 null
 */
export function useLatexAssist(
  getTarget: () => LatexTarget | null,
  regionAt: (text: string, caret: number) => [number, number] | null,
): LatexAssist {
  const keys = useShortcutKeys()
  const [completion, setCompletion] = useState<Completion | null>(null)
  /** 按 Esc 關閉清單的指令位置；同一個指令繼續輸入時不再出現 */
  const dismissed = useRef<number | null>(null)
  const frames = useRef<TemplateFrame[]>([])
  /** 上次看到的文字，用來找出修改的範圍 */
  const last = useRef('')
  /** 程式正在插入內容，不算使用者輸入 */
  const applying = useRef(false)
  /** Android 鍵盤打英文字母也算組字，按鍵名稱為 Unidentified */
  const virtualKey = useRef(false)

  /** 範本的位置跟上目前的文字與游標 */
  const sync = (target: LatexTarget) => {
    const text = target.text()
    const [caret] = target.selection()
    if (frames.current.length > 0) {
      if (text !== last.current) frames.current = shiftFrames(frames.current, editBetween(last.current, text, caret))
      frames.current = framesAt(frames.current, caret)
    }
    last.current = text
  }

  const apply = (target: LatexTarget, edit: TextEdit, kind: EditKind) => {
    sync(target)
    applying.current = true
    target.apply(edit, kind)
    applying.current = false
    frames.current = framesAt(shiftFrames(frames.current, edit), edit.caret)
    last.current = target.text()
  }

  const choose = (command: LatexCommand, from: number, to: number) => {
    const target = getTarget()
    if (!target) return
    const { edit, frame } = insertCommand(target.text(), from, to, command)
    setCompletion(null)
    apply(target, edit, 'other')
    if (frame) frames.current = [...frames.current, frame]
  }

  const insertUrl = () => {
    const target = getTarget()
    if (!target) return
    const [from, to] = target.selection()
    const found = insertUrlAt(target.text(), from, to)
    setCompletion(null)
    apply(target, found?.edit ?? { from: to, to, insert: '', caret: to }, 'other')
    if (found) frames.current = [...frames.current, found.frame]
  }

  const goNext = (): boolean => {
    const target = getTarget()
    if (!target || frames.current.length === 0) return false
    sync(target)
    const slot = nextSlot(frames.current, target.selection()[1])
    if (slot === null) return false
    apply(target, { from: slot, to: slot, insert: '', caret: slot }, 'other')
    return true
  }

  const accept = (command: LatexCommand) => {
    if (completion) choose(command, completion.start, completion.start + completion.prefix.length)
  }

  const dismiss = () => {
    if (!completion) return false
    dismissed.current = completion.start
    setCompletion(null)
    return true
  }

  /** 依游標前的文字更新清單；canOpen 為 false 時只更新已經出現的清單 */
  const updateCompletion = (target: LatexTarget, canOpen: boolean) => {
    if (!completion && !canOpen && dismissed.current === null) return
    const text = target.text()
    const [start, end] = target.selection()
    const found = start === end ? latexQueryAt(text, start) : null
    const query = found && regionAt(text, start) ? found : null
    if (query?.start !== dismissed.current) dismissed.current = null
    const open = query !== null && completion?.start === query.start
    if (!query || dismissed.current !== null || (!open && !canOpen)) {
      setCompletion(null)
      return
    }
    if (open && completion.prefix === query.prefix) return
    const commands = filterLatexCommands(query.prefix)
    setCompletion(commands.length > 0 ? { ...query, commands, selected: 0 } : null)
  }

  /** 括號與 $ 補上、跳過與一起刪除；手機虛擬鍵盤的 keydown 沒有字元，所以在 beforeinput 處理 */
  const onBeforeInput = (e: InputEvent) => {
    const target = getTarget()
    if (!target || applying.current || e.isComposing || !e.cancelable || e.defaultPrevented) return
    const typed = e.inputType === 'insertText' && e.data?.length === 1 ? e.data : null
    // 只有括號與 $ 需要處理，其他字元不必判斷是否在公式內
    if (typed ? !'{}()[]|$'.includes(typed) : e.inputType !== 'deleteContentBackward') return
    const text = target.text()
    const [from, to] = target.selection()
    const region = regionAt(text, from)
    const edit = typed === '$' ? typeDollar(text, from, to) : !region ? null : typed ? typeBracketIn(region, text, from, to, typed) : from === to ? (deleteEmptyFormula(text, from) ?? deleteBracketPairIn(region, text, from)) : null
    if (!edit) return
    e.preventDefault()
    setCompletion(null)
    apply(target, edit, typed ? 'insert' : 'delete')
  }
  const latest = useRef({ getTarget, onBeforeInput })
  useLayoutEffect(() => {
    latest.current = { getTarget, onBeforeInput }
  })
  useEffect(() => {
    const element = latest.current.getTarget()?.element
    if (!element) return
    const listener = (e: InputEvent) => latest.current.onBeforeInput(e)
    element.addEventListener('beforeinput', listener)
    return () => element.removeEventListener('beforeinput', listener)
  }, [])

  const onKeyDown = (e: KeyboardEvent): boolean => {
    virtualKey.current = e.key === 'Unidentified'
    const target = getTarget()
    if (!target || e.nativeEvent.isComposing) return false
    const handled = () => {
      e.preventDefault()
      e.stopPropagation()
      return true
    }
    if (e.key === 'Escape') return dismiss() ? handled() : false
    const combo = comboFromEvent(e.nativeEvent)
    if (completion) {
      const { commands, selected } = completion
      const action = matchAction(keys, 'completion', combo)
      if (action === 'acceptCompletion') accept(commands[selected])
      else if (action) {
        const step = action === 'nextCompletion' ? 1 : -1
        setCompletion({ ...completion, selected: (selected + step + commands.length) % commands.length })
      }
      if (action) return handled()
    }
    if (frames.current.length === 0 || matchAction(keys, 'template', combo) !== 'nextSlot') return false
    return goNext() && handled()
  }

  return {
    list: completion && (
      <CompletionList
        commands={completion.commands}
        selected={completion.selected}
        anchor={() => getTarget()?.anchor(completion.start, completion.start + completion.prefix.length)}
        bottom={() => getTarget()?.bottom?.()}
        onChoose={accept}
      />
    ),
    onKeyDown,
    onInput(e) {
      const target = getTarget()
      if (!target || applying.current) return
      sync(target)
      if (e.isComposing && !virtualKey.current) setCompletion(null)
      else updateCompletion(target, e.inputType === 'insertText' || e.inputType === 'insertCompositionText')
    },
    onSelect() {
      const target = getTarget()
      if (!target || applying.current) return
      if (frames.current.length > 0) sync(target)
      updateCompletion(target, false)
    },
    dismiss,
    close: () => setCompletion(null),
    insert(command) {
      const target = getTarget()
      if (target) choose(command, ...target.selection())
    },
    insertUrl,
    inUrl() {
      const target = getTarget()
      if (!target || frames.current.length === 0) return false
      if (!applying.current) sync(target)
      return frames.current.at(-1)?.link === true
    },
    nextSlot: goNext,
  }
}
