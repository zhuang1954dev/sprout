import { useEffect, useImperativeHandle, useLayoutEffect, useRef, useState } from 'react'
import type { KeyboardEvent, Ref } from 'react'
import { convertDocumentNote, insertDocumentNote } from '../../export/documentEdit'
import type { EditState } from '../../core/editStep'
import { latexRegion } from '../../core/latexContext'
import { formatLink } from '../../core/linkSyntax'
import type { LatexCommand } from '../../core/latexCommands'
import type { ImageSegment, Segment } from '../../core/model'
import { plainText } from '../../core/content'
import { comboFromEvent, matchAction } from '../../core/shortcuts'
import type { EditorStore } from '../../store/editorStore'
import { currentCanvas, currentFile } from '../../store/editorStore'
import type { FileSession } from '../../store/fileSession'
import { useAnimationStore } from '../animationContext'
import { contentToHtml } from '../contentDom'
import type { LinkTarget } from '../contentEditor'
import { createActions } from '../contentEditor'
import { runSourceAction } from '../edit/sourceActions'
import { useKeepCaretVisible } from '../edit/useKeepCaretVisible'
import type { InputEditor } from '../editorBridge'
import { escapeEditing, focusEditor } from '../editorBridge'
import type { Edit } from '../editTracker'
import { contentTarget } from '../latexTarget'
import { LinkDialog } from '../LinkDialog'
import { runShortcutCommand } from '../shortcutCommands'
import { useShortcutStore } from '../shortcutKeys'
import { useLatexAssist } from '../useLatexAssist'
import { clearDocumentHighlight, highlightDocument, markLine } from './documentHighlight'

export interface DocumentEditorHandle {
  /** 結束輸入法選字，把選字的結果算成一次輸入 */
  settle(): void
  /** 退回或重做後放回當時的內容與游標 */
  restore(state: EditState): void
}

interface Props {
  ref: Ref<DocumentEditorHandle>
  store: EditorStore
  session: FileSession
  /** 目前的內容；換成新的物件且文字不同時取代編輯區 */
  doc: { text: string }
  /** 以底色標示並捲到看得見的行（從 0 起算） */
  markedLine: number | null
  /** 輸入法選字中只回報 null，選字結束才算輸入 */
  onEdit: (text: string, edit: Edit | null) => void
  /** 插入的圖片寫成文字 */
  imageText: (image: ImageSegment) => string
  onMove: (direction: 'undo' | 'redo') => void
  onClose: () => void
}

const contentOf = (text: string): Segment[] => (text ? [{ type: 'text', text }] : [])

/** 整張 Markdown 的編輯區；按鍵依快捷鍵設定的「編輯中」情境 */
export function DocumentEditor({ ref, store, session, doc, markedLine, onEdit, imageText, onMove, onClose }: Props) {
  const shortcuts = useShortcutStore()
  const animation = useAnimationStore()
  const element = useRef<HTMLDivElement>(null)
  /** 編輯區只建立一次，呼叫時使用最新的函式 */
  const [latest] = useState<Pick<Props, 'onEdit' | 'imageText' | 'onMove'>>(() => ({ onEdit, imageText, onMove }))
  const shown = useRef<{ text: string } | null>(null)
  /** 編輯區目前的文字 */
  const text = useRef('')
  useLayoutEffect(() => {
    Object.assign(latest, {
      onEdit: (next: string, edit: Edit | null) => {
        text.current = next
        onEdit(next, edit)
      },
      imageText,
      onMove,
    })
  })
  const [link, setLink] = useState<LinkTarget | null>(null)
  const insertLatex = useRef<(command: LatexCommand) => void>(() => undefined)
  const [actions] = useState(() => {
    const base = createActions(
      () => undefined,
      false,
      store,
      session.loadImage,
      session.saveImage,
      (content, edit) => latest.onEdit(plainText(content), edit ?? null),
      setLink,
      (direction) => latest.onMove(direction),
      { imageText: (image) => latest.imageText(image), highlight: highlightDocument },
    )
    return {
      ...base,
      insertNote: () => base.applyEdit(insertDocumentNote(base.text(), base.selection()[1]), 'other'),
      convertNote: (mode: Parameters<typeof base.convertNote>[0]) => {
        const change = convertDocumentNote(base.text(), ...base.selection(), mode)
        if (change) base.applyEdit(change, 'other')
        else base.focus()
      },
    }
  })
  const [editor] = useState((): InputEditor => ({ ...actions, insertLatex: (command) => insertLatex.current(command) }))

  useImperativeHandle(ref, () => ({ settle: actions.settle, restore: actions.restore }), [actions])

  useLayoutEffect(() => {
    const el = element.current
    if (!el || shown.current === doc) return
    const first = shown.current === null
    shown.current = doc
    // 內容相同時不動編輯區，游標留在原處
    if (text.current === doc.text) return
    text.current = doc.text
    if (first) el.innerHTML = contentToHtml(contentOf(doc.text), { filler: true })
    else {
      const scrollTop = el.parentElement?.scrollTop ?? 0
      const caret = document.activeElement === el ? Math.min(actions.selection()[0], doc.text.length) : 0
      actions.restore({ content: contentOf(doc.text), selection: [caret, caret] })
      if (el.parentElement) el.parentElement.scrollTop = scrollTop
    }
    highlightDocument(el)
  }, [actions, doc])

  useEffect(() => {
    const el = element.current
    if (!el) return
    const detach = actions.attach(el)
    highlightDocument(el)
    document.addEventListener('selectionchange', actions.saveSelection)
    let release: (() => void) | undefined
    const onFocus = () => {
      release?.()
      release = focusEditor(editor)
    }
    el.addEventListener('focus', onFocus)
    return () => {
      detach()
      document.removeEventListener('selectionchange', actions.saveSelection)
      el.removeEventListener('focus', onFocus)
      release?.()
      clearDocumentHighlight()
    }
  }, [actions, editor])

  useEffect(() => {
    const el = element.current
    if (!el) return
    const range = markLine(el, markedLine)
    const scroller = el.parentElement
    if (!range || !scroller) return
    const line = range.getBoundingClientRect()
    const area = scroller.getBoundingClientRect()
    if (line.top < area.top || line.bottom > area.bottom) scroller.scrollTop += line.top - area.top - area.height / 3
  }, [markedLine, doc])

  useKeepCaretVisible(element, actions)

  const latex = useLatexAssist(() => element.current && contentTarget(element.current, actions), latexRegion)
  useEffect(() => {
    insertLatex.current = latex.insert
  })

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (latex.onKeyDown(e) || e.nativeEvent.isComposing || link) return
    if (e.key === 'Escape') {
      e.preventDefault()
      e.stopPropagation()
      escapeEditing(onClose)
      return
    }
    const action = matchAction(shortcuts.getState(), 'editing', comboFromEvent(e.nativeEvent))
    if (action || e.key === 'Enter' || e.key === 'Tab') e.preventDefault()
    if (action === 'finishEditing') onClose()
    else if (action === 'editUndo') onMove('undo')
    else if (action === 'editRedo') onMove('redo')
    else if (action && !runSourceAction(actions, action, animation.getState().autoNumber.editPanel)) runShortcutCommand(action)
  }

  return (
    <>
      <div
        ref={element}
        role="textbox"
        aria-multiline="true"
        aria-label="Markdown 內容"
        className="box-border min-h-full w-full cursor-text px-4 py-3 text-left text-14 leading-6 whitespace-pre-wrap text-ink outline-none select-text mobile:text-16 [overflow-wrap:anywhere]"
        contentEditable
        suppressContentEditableWarning
        spellCheck={false}
        onInput={(e) => {
          actions.update()
          latex.onInput(e.nativeEvent as InputEvent)
        }}
        onSelect={latex.onSelect}
        onKeyDown={onKeyDown}
        onPaste={(e) => {
          e.preventDefault()
          actions.paste(e.clipboardData)
        }}
        onCopy={(e) => {
          e.preventDefault()
          actions.copy(e.clipboardData, false)
        }}
        onCut={(e) => {
          e.preventDefault()
          actions.copy(e.clipboardData, true)
        }}
        onDrop={(e) => e.preventDefault()}
        onBlur={latex.close}
      />
      {latex.list}
      {link && (
        <LinkDialog
          label={link.label}
          url={link.url}
          editing={link.editing}
          canvases={currentFile(store.getState()).canvases}
          currentCanvasId={currentCanvas(store.getState()).id}
          onSubmit={(label, url) => actions.closeLink(link, formatLink(label, url))}
          onRemove={() => actions.closeLink(link, link.rawLabel, true)}
          onCancel={() => actions.closeLink(link)}
        />
      )}
    </>
  )
}
