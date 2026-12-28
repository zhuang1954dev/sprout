import type { IndentDirection } from '../core/lineIndent'
import type { AutoNumberResult } from '../core/autoNumber'
import { autoNumberNewLine } from '../core/autoNumber'
import { noteBackspace, noteNewLine } from '../core/noteLineEdit'
import type { NoteConvertMode } from '../core/noteLines'
import { convertNoteLines } from '../core/noteLines'
import { convertToTable } from '../core/tableConvert'
import { insertCodeBlock } from '../core/codeBlockConvert'
import { plainText } from '../core/content'
import type { Segment } from '../core/model'
import { insertsIntoCode, insideCode } from '../core/codeBlock'
import { editableOffset, formulaSource, formulaToText, textToFormula } from '../core/plainTextFormula'
import type { EditorStore } from '../store/editorStore'
import { currentFile } from '../store/editorStore'
import type { ContentPos } from './contentDom'
import { ZERO_WIDTH_SPACE, contentFromDom, contentToHtml, rangeAtUnits } from './contentDom'
import { localizePayloadContent, payloadHtml, readPayload, textSegments } from './clipboardContent'
import { OBJECT_CHAR, indentEditor, replaceUnits, unitText, unitsAt } from './editorIndent'
import { highlightFormulas } from './formulaHighlight'
import { imageFromClipboard, storeImage } from './imageFile'
import type { LoadImage } from './imageUrl'
import { imageUrl } from './imageUrl'
import { findLinkAt, unescapeLinkLabel } from '../core/linkSyntax'
import type { Mark } from '../core/inlineMarks'
import { removeFormatAt } from '../core/inlineFormatToggle'
import { showToast } from './toast'
import type { EditState } from '../core/editStep'
import type { Edit } from './editTracker'
import { createEditTracker, listenEdits } from './editTracker'

export type SaveImage = (blob: Blob) => Promise<string>

/** 連結視窗的內容；start／end 為要取代的範圍（編輯器單位） */
export interface LinkTarget {
  label: string
  url: string
  editing: boolean
  start: number
  end: number
  /** 移除連結時保留的名稱原文 */
  rawLabel: string
}

/** 編輯器中錢號以 \$ 表示，視窗中顯示為 $ */
const fromEditorText = (text: string) => text.replaceAll('\\$', '$')

/** 行內格式記號對應的格式 */
const MARKS: Record<string, Mark> = { '**': 'bold', '*': 'italic', '~~': 'strike', '`': 'code' }

function hydrateImage(span: HTMLElement, load: LoadImage) {
  void imageUrl(load, span.dataset.assetId!).then((url) => {
    if (!url) return
    const img = document.createElement('img')
    img.src = url
    img.alt = ''
    img.draggable = false
    span.replaceChildren(img)
  })
}

/** 依內容位置放游標（公式展開後寬度改變，不能用點擊座標）；沒有位置時全選 */
export function placeCaret(el: HTMLElement, content: Segment[], pos: ContentPos | null) {
  const selection = window.getSelection()
  if (!selection) return
  let range: Range
  if (pos) range = rangeAtUnits(el, editableOffset(content, pos.segment, pos.offset))
  else {
    range = document.createRange()
    range.selectNodeContents(el)
  }
  selection.removeAllRanges()
  selection.addRange(range)
}

export function hydrateImages(el: HTMLElement, load: LoadImage) {
  el.querySelectorAll<HTMLElement>('[data-asset-id]').forEach((span) => hydrateImage(span, load))
}

function atomOf(segment: Segment): Node {
  const template = document.createElement('template')
  template.innerHTML = contentToHtml([segment])
  return template.content.firstChild!
}

/** 位置所在的行號（從 0 起算） */
const lineAt = (text: string, pos: number) => text.slice(0, pos).split('\n').length - 1

/** 圖片前後沒有文字時補零寬字元，游標落在文字上，高度維持一行 */
export function padImages(root: HTMLElement) {
  root.querySelectorAll<HTMLElement>('[data-asset-id]').forEach((span) => {
    const prev = span.previousSibling
    if (!(prev instanceof Text && prev.data)) span.before(ZERO_WIDTH_SPACE)
    const next = span.nextSibling
    if (!(next instanceof Text && next.data)) span.after(ZERO_WIDTH_SPACE)
  })
}

/** 游標緊鄰圖片旁的零寬字元時先越過它，方向鍵與 Backspace／Delete 才會直接作用在圖片上 */
export function skipPadding(key: string) {
  const backward = key === 'Backspace' || key === 'ArrowLeft'
  const forward = key === 'Delete' || key === 'ArrowRight'
  if (!backward && !forward) return
  const selection = window.getSelection()
  if (!selection || !selection.isCollapsed || !(selection.anchorNode instanceof Text)) return
  const text = selection.anchorNode
  const offset = selection.anchorOffset
  if (backward && text.data[offset - 1] === ZERO_WIDTH_SPACE) selection.collapse(text, offset - 1)
  if (forward && text.data[offset] === ZERO_WIDTH_SPACE) selection.collapse(text, offset + 1)
}

/** 編輯區放在可捲動的面板中時，捲到看得見游標 */
function revealRange(el: HTMLElement, range: Range) {
  const scroller = el.parentElement
  const caret = range.getBoundingClientRect()
  if (!scroller || caret.height === 0 || !el.closest('[data-panel="edit"]')) return
  const area = scroller.getBoundingClientRect()
  if (caret.top < area.top) scroller.scrollTop -= area.top - caret.top
  else if (caret.bottom > area.bottom) scroller.scrollTop += caret.bottom - area.bottom
}

/**
 * 內容編輯器的操作（節點與備註共用）；編輯器中公式以 $latex$ 文字修改，只有圖片是整塊。
 * onCommit 收到整理後的內容；once 為 true 時只保存一次（節點編輯結束後就關閉編輯器）
 */
export function createActions(
  onCommit: (content: Segment[]) => void,
  once: boolean,
  store: EditorStore,
  load: LoadImage,
  save: SaveImage,
  /** 內容改變；edit 為這次輸入，選字中或由外部取代內容時沒有 */
  setDraft: (content: Segment[], edit?: Edit) => void,
  setLink: (target: LinkTarget | null) => void,
  /** 瀏覽器觸發的復原與重做（例如 iPhone 搖動）；沒有時由瀏覽器處理 */
  onHistory?: (direction: 'undo' | 'redo') => void,
) {
  let done = false
  /** 連結視窗開著時，編輯器失去焦點不結束編輯 */
  let linkOpen = false
  let element: HTMLElement | null = null
  /** 最後一次在編輯器內的游標 */
  let saved: Range | null = null
  const root = () => element!
  const read = () => contentFromDom(root(), { editor: true })
  const show = (content: Segment[], edit?: Edit) => {
    setDraft(content, edit)
    highlightFormulas(root())
  }
  const tracker = createEditTracker(
    () => ({ content: read(), selection: units(currentRange()) }),
    (edit) => show(edit.after.content, edit),
    (content) => show(content),
  )
  const update = () => tracker.input()

  const nodesFor = (segments: Segment[]): Node[] =>
    segments.map((segment) => {
      if (segment.type === 'text') return document.createTextNode(segment.text)
      const atom = atomOf(segment)
      if (atom instanceof HTMLElement && segment.type === 'image') hydrateImage(atom, load)
      return atom
    })

  const placeCaretAt = (range: Range) => {
    saved = range
    if (document.activeElement !== root()) return
    const selection = window.getSelection()
    selection?.removeAllRanges()
    selection?.addRange(range)
  }

  const currentRange = (): Range => {
    const selection = window.getSelection()
    if (selection && selection.rangeCount > 0 && root().contains(selection.getRangeAt(0).startContainer)) {
      return selection.getRangeAt(0).cloneRange()
    }
    if (saved && root().contains(saved.startContainer)) return saved.cloneRange()
    const range = document.createRange()
    range.selectNodeContents(root())
    range.collapse(false)
    return range
  }

  /** 以新內容取代 range 時，新內容是否在程式碼區塊裡 */
  const intoCode = (range: Range) => insertsIntoCode(unitText(root()), ...units(range))

  /** 插入內容（公式轉為 $...$ 文字），游標移到插入內容之後 */
  /** 插入位置在備註行時，多行區塊公式的每一行補上 `> `，仍留在備註中 */
  const sourceFor = (content: Segment[], range: Range): Segment[] => {
    const text = unitText(root())
    const at = unitsAt(root(), range.startContainer, range.startOffset)
    const toSource = intoCode(range) ? formulaSource : (value: Segment[]) => formulaToText(value, true)
    if (!text.startsWith('>', text.lastIndexOf('\n', at - 1) + 1)) return toSource(content)
    const [first, ...rest] = toSource([{ type: 'text', text: '> ' }, ...content])
    const head = first.type === 'text' ? first.text.slice(2) : ''
    return head ? [{ type: 'text', text: head }, ...rest] : rest
  }

  const insert = (content: Segment[], range: Range) => {
    const segments = sourceFor(content, range)
    if (segments.every((segment) => segment.type === 'text')) {
      placeCaretAt(range)
      document.execCommand('insertText', false, plainText(segments))
      update()
      return
    }
    range.deleteContents()
    const nodes = nodesFor(segments)
    const fragment = document.createDocumentFragment()
    fragment.append(...nodes)
    range.insertNode(fragment)
    const last = nodes[nodes.length - 1]
    padImages(root())
    // 游標放在文字節點內，高度才會是一行
    const after = document.createRange()
    const next = last.nextSibling
    if (last instanceof Text) after.setStart(last, last.data.length)
    else if (next instanceof Text) after.setStart(next, next.data.startsWith(ZERO_WIDTH_SPACE) ? 1 : 0)
    else after.setStartAfter(last)
    placeCaretAt(after)
    update()
  }

  const units = (range: Range): [number, number] => [
    unitsAt(root(), range.startContainer, range.startOffset),
    unitsAt(root(), range.endContainer, range.endOffset),
  ]

  /** 套用文字修改（以「\n」開頭的插入用換行指令，維持換行的 DOM），游標移到 caret */
  const apply = (result: AutoNumberResult) => {
    for (const { at, remove, insert } of [...result.edits].reverse()) {
      if (!insert.startsWith('\n')) {
        replaceUnits(root(), at, remove, insert)
        continue
      }
      const target = rangeAtUnits(root(), at)
      const until = rangeAtUnits(root(), at + remove)
      target.setEnd(until.startContainer, until.startOffset)
      placeCaretAt(target)
      document.execCommand('insertLineBreak')
      replaceUnits(root(), at + 1, 0, insert.slice(1))
    }
    placeCaretAt(rangeAtUnits(root(), result.caret))
    update()
  }

  /** 以編輯器文字（公式已是 $...$）取代編輯器的內容 */
  const replaceSource = (content: Segment[]) => {
    const el = root()
    el.innerHTML = contentToHtml(content, { filler: true })
    hydrateImages(el, load)
    padImages(el)
    saved = null
  }

  /** 以新內容取代編輯器的內容 */
  const replace = (content: Segment[]) => replaceSource(formulaToText(content))

  return {
    /** 編輯區的內容放好後呼叫；回傳解除事件的函式 */
    attach(el: HTMLElement): () => void {
      element = el
      tracker.reset()
      return listenEdits(el, tracker, onHistory)
    },
    update,
    settle: tracker.settle,
    /** 編輯器目前的內容 */
    content: () => textToFormula(read()),
    /** 保存內容；連結視窗開著時不保存，回傳 false */
    commit(): boolean {
      if (linkOpen) return false
      if (done) return true
      tracker.settle()
      if (once) done = true
      onCommit(textToFormula(read()))
      return true
    },
    /** 以新內容取代編輯器的內容（例如面板在備註最後加入公式、圖片之後） */
    reset(content: Segment[]) {
      replace(content)
      tracker.reset()
      show(read())
    },
    /** 退回或重做後放回編輯區的內容與游標 */
    restore(state: EditState) {
      const [start, end] = state.selection
      replaceSource(state.content)
      const range = rangeAtUnits(root(), start)
      const until = rangeAtUnits(root(), end)
      range.setEnd(until.startContainer, until.startOffset)
      placeCaretAt(range)
      tracker.reset(state)
      highlightFormulas(root())
      revealRange(root(), range)
    },
    /** 把起點（選取範圍的第一行或游標所在行）起的行轉為備註（規則見 core/noteLines），仍在編輯中 */
    convertNote(mode: NoteConvertMode) {
      if (done) return
      tracker.operate('other', () => {
        const [start, end] = units(currentRange())
        const text = unitText(root())
        const result = convertNoteLines(read(), lineAt(text, start), lineAt(text, end), mode)
        root().focus({ preventScroll: true })
        if (!result) {
          placeCaretAt(currentRange())
          return
        }
        replaceSource(result.content)
        placeCaretAt(rangeAtUnits(root(), result.caret))
        update()
      })
    },
    /** 把選取範圍涵蓋的行轉為表格（規則見 core/tableConvert），仍在編輯中；沒有選取時提示 */
    convertTable() {
      if (done) return
      tracker.operate('other', () => {
        const range = currentRange()
        const [start, end] = units(range)
        const text = unitText(root())
        root().focus({ preventScroll: true })
        const result = start === end ? null : convertToTable(read(), lineAt(text, start), lineAt(text, text[end - 1] === '\n' ? end - 1 : end))
        if (!result) {
          placeCaretAt(range)
          if (start === end) showToast('請先選取要轉成表格的文字')
          return
        }
        replaceSource(result.content)
        placeCaretAt(rangeAtUnits(root(), result.caret))
        update()
      })
    },
    /** 插入程式碼區塊（規則見 core/codeBlockConvert）：有選取時包住選取的行，沒有選取時插入空的區塊，仍在編輯中 */
    insertCodeBlock() {
      if (done) return
      tracker.operate('other', () => {
        const range = currentRange()
        const [start, end] = units(range)
        root().focus({ preventScroll: true })
        const result = insertCodeBlock(read(), start, end)
        if (!result) {
          placeCaretAt(range)
          return
        }
        replaceSource(result.content)
        placeCaretAt(rangeAtUnits(root(), result.caret))
        update()
      })
    },
    /** 焦點回到編輯器，游標放回上次的位置 */
    focus() {
      root().focus({ preventScroll: true })
      placeCaretAt(currentRange())
    },
    /** 目前（或上次）的選取範圍，以編輯器單位表示 */
    selection(): [number, number] {
      const range = currentRange()
      return [unitsAt(root(), range.startContainer, range.startOffset), unitsAt(root(), range.endContainer, range.endOffset)]
    },
    /** 取得焦點並選取指定範圍（編輯器單位） */
    focusAt(start: number, end: number) {
      root().focus({ preventScroll: true })
      const range = rangeAtUnits(root(), start)
      const until = rangeAtUnits(root(), end)
      range.setEnd(until.startContainer, until.startOffset)
      placeCaretAt(range)
    },
    /** 在游標位置插入內容（例如工具列加入的公式、圖片）；焦點先回到編輯器 */
    insertContent(content: Segment[]) {
      if (done) return
      tracker.operate('other', () => {
        const range = currentRange()
        root().focus({ preventScroll: true })
        insert(content, range)
      })
    },
    /** 行內格式：游標或選取範圍在該格式內時移除那組記號；否則選取文字前後加上記號，沒有選取時插入成對記號，游標放在中間 */
    wrap(marker: string) {
      if (done) return
      tracker.operate('other', () => {
        const range = currentRange()
        root().focus({ preventScroll: true })
        const [start, finish] = units(range)
        const removed = removeFormatAt(unitText(root()), start, finish, MARKS[marker], OBJECT_CHAR)
        if (removed) {
          for (const { at, remove } of [...removed.edits].reverse()) replaceUnits(root(), at, remove, '')
          const selected = rangeAtUnits(root(), removed.caret)
          const until = rangeAtUnits(root(), removed.end)
          selected.setEnd(until.startContainer, until.startOffset)
          placeCaretAt(selected)
          update()
          return
        }
        const end = document.createRange()
        end.setStart(range.endContainer, range.endOffset)
        const closing = document.createTextNode(marker)
        end.insertNode(closing)
        const opening = document.createTextNode(marker)
        range.collapse(true)
        range.insertNode(opening)
        const inner = document.createRange()
        inner.setStartAfter(opening)
        inner.setEndBefore(closing)
        placeCaretAt(inner)
        update()
      })
    },
    /** 換行；autoNumber 為 true 時，「數字. 」開頭的行自動編號、備註行接續備註（規則見 core/autoNumber、core/noteLineEdit） */
    newLine(autoNumber: boolean) {
      if (done) return
      tracker.operate('newline', () => {
        const [start, end] = units(currentRange())
        const text = unitText(root())
        const result = autoNumber ? (autoNumberNewLine(text, start, end) ?? noteNewLine(text, start, end)) : null
        if (!result) {
          document.execCommand('insertLineBreak')
          update()
          return
        }
        apply(result)
      })
    },
    /** 游標在備註行的記號之後按 Backspace：移除記號，回傳是否已處理 */
    backspace(): boolean {
      if (done) return false
      const [start, end] = units(currentRange())
      const result = noteBackspace(unitText(root()), start, end)
      if (!result) return false
      tracker.operate('delete', () => apply(result))
      return true
    },
    indent(direction: IndentDirection) {
      if (done) return
      tracker.operate('other', () => {
        placeCaretAt(indentEditor(root(), currentRange(), direction))
        update()
      })
    },
    openLink() {
      if (done || linkOpen) return
      const range = currentRange()
      const text = unitText(root())
      let start = unitsAt(root(), range.startContainer, range.startOffset)
      const end = unitsAt(root(), range.endContainer, range.endOffset)
      const found = findLinkAt(text, start, end)
      linkOpen = true
      if (found) {
        setLink({
          label: unescapeLinkLabel(fromEditorText(found.label)),
          url: fromEditorText(found.url),
          editing: true,
          start: found.start,
          end: found.end,
          rawLabel: found.label,
        })
        return
      }
      const selected = text.slice(start, end)
      if (selected.includes(OBJECT_CHAR)) start = end
      setLink({
        label: start === end ? '' : unescapeLinkLabel(fromEditorText(selected)),
        url: '',
        editing: false,
        start,
        end,
        rawLabel: '',
      })
    },
    /** 關閉連結視窗：text 為取代 [start, end] 的內容（raw 時不跳脫錢號）；沒有時只回到原游標 */
    closeLink(target: LinkTarget, text?: string, raw = false) {
      linkOpen = false
      setLink(null)
      const el = root()
      el.focus({ preventScroll: true })
      if (text === undefined) {
        placeCaretAt(saved ?? currentRange())
        return
      }
      const range = rangeAtUnits(el, target.start)
      const end = rangeAtUnits(el, target.end)
      range.setEnd(end.startContainer, end.startOffset)
      tracker.operate('other', () => {
        if (raw) {
          placeCaretAt(range)
          document.execCommand('insertText', false, text)
          update()
        } else insert([{ type: 'text', text }], range)
      })
    },
    saveSelection() {
      const selection = window.getSelection()
      if (!selection || selection.rangeCount === 0) return
      const range = selection.getRangeAt(0)
      if (root().contains(range.startContainer)) saved = range.cloneRange()
    },
    /** 複製選取範圍：文字中的公式寫成 $...$，並附本工具格式 */
    copy(data: DataTransfer, cut: boolean) {
      const selection = window.getSelection()
      if (!selection || selection.rangeCount === 0 || selection.isCollapsed) return
      const range = selection.getRangeAt(0)
      if (!root().contains(range.commonAncestorContainer)) return
      const selected = contentFromDom(range.cloneContents())
      const content = insideCode(unitText(root()), ...units(range)) ? selected : textToFormula(selected)
      const text = plainText(content)
      const fileId = currentFile(store.getState()).id
      data.setData('text/plain', text)
      data.setData('text/html', payloadHtml({ kind: 'content', fileId, content }, text))
      if (cut) {
        tracker.operate('other', () => {
          range.deleteContents()
          update()
        })
      }
    },
    paste(data: DataTransfer) {
      const range = currentRange()
      const later = (task: Promise<Segment[]>) =>
        void task.then(
          (segments) => {
            if (!done) tracker.operate('other', () => insert(segments, range))
          },
          () => undefined,
        )
      const payload = readPayload(data.getData('text/html'))
      if (payload) {
        later(localizePayloadContent(payload, currentFile(store.getState()).id, { load, save }))
        return
      }
      const file = imageFromClipboard(data)
      if (file) {
        later(storeImage(save, file).then((image) => [image]))
        return
      }
      const text = data.getData('text/plain')
      const segments: Segment[] = intoCode(range) ? [{ type: 'text', text }] : textSegments(data.getData('text/html'), text)
      tracker.operate('other', () => insert(segments, range))
    },
  }
}

export type ContentEditorActions = ReturnType<typeof createActions>

/** 刪除前一個字（含手機鍵盤的刪除鍵）時，先交給備註記號的 Backspace 規則 */
export function noteBackspaceListener(actions: ContentEditorActions) {
  return (e: InputEvent) => {
    if (e.inputType === 'deleteContentBackward' && !e.isComposing && actions.backspace()) e.preventDefault()
  }
}
