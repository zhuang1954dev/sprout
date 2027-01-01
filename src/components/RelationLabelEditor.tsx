import { useEffect, useRef, useState } from 'react'
import type { KeyboardEvent } from 'react'
import type { Point, Segment } from '../core/model'
import { applyTextEdits, autoNumberNewLine } from '../core/autoNumber'
import { comboFromEvent, matchAction } from '../core/shortcuts'
import { useAnimationStore } from './animationContext'
import { useShortcutStore } from './shortcutKeys'
import type { Edit } from './editTracker'
import { createEditTracker, listenEdits } from './editTracker'
import { currentDraft, escapeEditing, focusEditor, labelEditor, moveEditing, publishDraft, subscribeDraft, subscribeRestore, typingInPanel } from './editorBridge'
import type { InputEditor } from './editorBridge'
import { runSourceAction } from './edit/sourceActions'
import { contentEquals, normalizeContent, textContent } from '../core/content'
import { labelOf, labelSource, mergeLabelNote, mergeNoteLines, splitNoteLines } from '../core/noteLines'
import { formulaToText, textToFormula } from '../core/plainTextFormula'
import { runShortcutCommand } from './shortcutCommands'

interface Props {
  label: string
  /** 進入編輯時游標在標籤中的位置；沒有時放在最後 */
  caret: number | null
  /** 標籤中心（畫布座標） */
  at: Point
  /** 結束編輯（標籤與編輯面板中的 > 備註行一起保存；內容沒變時由 store 略過，不算一步） */
  onFinish: () => void
}

/** 編輯面板中的 > 備註行 */
const draftNote = () => {
  const draft = currentDraft()
  return draft ? splitNoteLines(draft).note : undefined
}

/** 記錄標籤輸入框的每次輸入；內容為標籤加上編輯面板中的 > 備註行，和面板一樣以原文（公式寫成 `$...$`）記錄 */
function createLabelActions(publish: (content: Segment[], edit?: Edit) => void) {
  let el: HTMLTextAreaElement | null = null
  const tracker = createEditTracker(
    () => ({
      content: mergeNoteLines(textContent(el?.value ?? ''), formulaToText(draftNote() ?? [])),
      selection: [el?.selectionStart ?? 0, el?.selectionEnd ?? 0],
    }),
    (edit) => publish(edit.after.content, edit),
    publish,
  )
  return {
    tracker,
    attach(input: HTMLTextAreaElement) {
      el = input
      tracker.reset()
      return listenEdits(input, tracker, moveEditing)
    },
  }
}

/** 關聯線標籤的編輯框：純文字，可換行，只有標籤（> 備註行在編輯面板編輯），和編輯面板即時同步；按鍵依快捷鍵設定的「編輯中」情境 */
export function RelationLabelEditor({ label, caret, at, onFinish }: Props) {
  const shortcuts = useShortcutStore()
  const animation = useAnimationStore()
  const ref = useRef<HTMLTextAreaElement>(null)
  const finishedRef = useRef(false)
  const startCaret = useRef(caret)
  /** 格式、插入等動作移到面板執行 */
  const panelRef = useRef<InputEditor | null>(null)

  const resize = () => {
    const el = ref.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${el.scrollHeight}px`
  }

  useEffect(() => {
    const el = ref.current
    if (!el) return
    resize()
    // 編輯中從「面板在標籤旁邊」換過來時，游標留在面板
    if (typingInPanel()) return
    el.focus()
    const start = startCaret.current ?? el.value.length
    el.setSelectionRange(start, start)
  }, [])

  const [self] = useState(() => ({}))

  const [{ tracker, attach }] = useState(() => createLabelActions((content, edit) => publishDraft(textToFormula(content), self, edit)))

  useEffect(() => {
    if (ref.current) return attach(ref.current)
  }, [attach])

  /** 編輯面板功能列依這裡的游標換內容，動作移到面板執行 */
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const editor = labelEditor({
      text: () => el.value,
      selection: () => [el.selectionStart, el.selectionEnd],
      focus: () => el.focus(),
      settle: tracker.settle,
    })
    panelRef.current = editor
    const onFocus = () => void focusEditor(editor)
    if (document.activeElement === el) onFocus()
    el.addEventListener('focus', onFocus)
    return () => el.removeEventListener('focus', onFocus)
  }, [tracker])

  /** 在編輯面板輸入時，這裡的標籤跟著更新 */
  useEffect(
    () =>
      subscribeDraft((content, source) => {
        const el = ref.current
        if (source === self || !el) return
        // 內容相同時保留原本的寫法，例如輸入到一半的 `\$`
        if (!contentEquals(normalizeContent(content), mergeLabelNote(el.value, draftNote()))) {
          el.value = labelOf(content)
          resize()
        }
        tracker.reset()
      }),
    [self, tracker],
  )

  /** 退回或重做編輯中的一步 */
  useEffect(
    () =>
      subscribeRestore((state) => {
        const el = ref.current
        if (!el) return
        el.value = labelSource(state.content)
        el.setSelectionRange(...state.selection)
        resize()
      }),
    [],
  )

  const finish = () => {
    if (finishedRef.current) return
    finishedRef.current = true
    tracker.settle()
    onFinish()
  }

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.nativeEvent.isComposing) return
    if (e.key === 'Escape') {
      e.preventDefault()
      escapeEditing(finish)
      return
    }
    const action = matchAction(shortcuts.getState(), 'editing', comboFromEvent(e.nativeEvent))
    // 沒有指定動作的 Enter、Tab 也不交給瀏覽器（避免換行或移走焦點）
    if (action || e.key === 'Enter' || e.key === 'Tab') e.preventDefault()
    if (action === 'finishEditing') finish()
    else if (action === 'editUndo') moveEditing('undo')
    else if (action === 'editRedo') moveEditing('redo')
    else if (action === 'newLine') {
      const el = e.currentTarget
      tracker.operate('newline', () => {
        const result = animation.getState().autoNumber.relationLabel
          ? autoNumberNewLine(el.value, el.selectionStart, el.selectionEnd)
          : null
        if (result) {
          el.value = applyTextEdits(el.value, result.edits)
          el.setSelectionRange(result.caret, result.caret)
        } else el.setRangeText('\n', el.selectionStart, el.selectionEnd, 'end')
        tracker.input()
      })
      resize()
    } else if (action && !(panelRef.current && runSourceAction(panelRef.current, action))) runShortcutCommand(action)
  }

  return (
    <textarea
      ref={ref}
      aria-label="關聯線標籤"
      className="mind-editor absolute z-2 box-border w-40 -translate-1/2 resize-none overflow-hidden rounded-md border border-accent bg-white px-1.5 py-0.5 text-center font-inherit text-13 leading-5 text-ink outline-none"
      style={{ left: at.x, top: at.y }}
      rows={1}
      defaultValue={label}
      onInput={() => {
        resize()
        tracker.input()
      }}
      onKeyDown={onKeyDown}
    />
  )
}
