import type { IndentDirection } from '../core/lineIndent'
import type { AutoNumberResult } from '../core/autoNumber'
import { autoNumberNewLine } from '../core/autoNumber'
import { noteNewLine } from '../core/noteLineEdit'
import type { NoteConvertMode } from '../core/noteLines'
import { convertNoteLines } from '../core/noteLines'
import { plainText } from '../core/content'
import type { Segment } from '../core/model'
import { editableOffset, formulaToText, textToFormula } from '../core/plainTextFormula'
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
import type { TextStylePatch } from '../core/textStyleEdit'
import { applyTextStyle, deleteKeepingTags, removeEmptyTextStyles, styledBackspace } from '../core/textStyleEdit'
import type { Mark } from '../core/inlineMarks'
import { removeFormatAt } from '../core/inlineFormatToggle'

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
  setDraft: (content: Segment[]) => void,
  setLink: (target: LinkTarget | null) => void,
) {
  let done = false
  /** 連結視窗開著時，編輯器失去焦點不結束編輯 */
  let linkOpen = false
  let element: HTMLElement | null = null
  /** 最後一次在編輯器內的游標 */
  let saved: Range | null = null
  const root = () => element!
  const read = () => contentFromDom(root(), { editor: true })
  /** 保存的內容：移除刪空了的文字樣式標籤 */
  const finalContent = () =>
    textToFormula(read().map((segment) => (segment.type === 'text' ? { ...segment, text: removeEmptyTextStyles(segment.text) } : segment)))
  const update = () => {
    setDraft(read())
    highlightFormulas(root())
  }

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

  /** 插入內容（公式轉為 $...$ 文字），游標移到插入內容之後 */
  const insert = (content: Segment[], range: Range) => {
    const segments = formulaToText(content, true)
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

  /** 選取範圍碰到隱藏的文字樣式標籤時，只刪範圍內看得到的字、保留標籤，游標留在範圍開頭；回傳是否已處理 */
  const clearSelectionKeepingTags = (): boolean => {
    const [start, end] = units(currentRange())
    if (start === end) return false
    const result = deleteKeepingTags(unitText(root()), start, end, true)
    if (!result) return false
    apply(result)
    return true
  }

  /** 以新內容取代編輯器的內容 */
  const replace = (content: Segment[]) => {
    const el = root()
    el.innerHTML = contentToHtml(formulaToText(content), { filler: true })
    hydrateImages(el, load)
    padImages(el)
    saved = null
  }

  return {
    attach(el: HTMLElement) {
      element = el
    },
    update,
    /** 編輯器目前的內容 */
    content: () => textToFormula(read()),
    /** 保存內容；連結視窗開著時不保存，回傳 false */
    commit(): boolean {
      if (linkOpen) return false
      if (done) return true
      if (once) done = true
      onCommit(finalContent())
      return true
    },
    /** 以新內容取代編輯器的內容（例如面板在備註最後加入公式、圖片之後） */
    reset(content: Segment[]) {
      replace(content)
      update()
    },
    /** 把起點（選取範圍的第一行或游標所在行）起的行轉為備註（規則見 core/noteLines），仍在編輯中 */
    convertNote(mode: NoteConvertMode) {
      if (done) return
      const [start, end] = units(currentRange())
      const text = unitText(root())
      const lineOf = (pos: number) => text.slice(0, pos).split('\n').length - 1
      const result = convertNoteLines(read(), lineOf(start), lineOf(end), mode)
      root().focus({ preventScroll: true })
      if (!result) {
        placeCaretAt(currentRange())
        return
      }
      replace(result.content)
      placeCaretAt(rangeAtUnits(root(), result.caret))
      update()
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
      const range = currentRange()
      root().focus({ preventScroll: true })
      insert(content, range)
    },
    /** 行內格式：游標或選取範圍在該格式內時移除那組記號；否則選取文字前後加上記號，沒有選取時插入成對記號，游標放在中間 */
    wrap(marker: string) {
      if (done) return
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
    },
    /** 換行；autoNumber 為 true 時，「數字. 」開頭的行自動編號、備註行接續備註（規則見 core/autoNumber、core/noteLineEdit） */
    newLine(autoNumber: boolean) {
      if (done) return
      const [start, end] = units(currentRange())
      const text = unitText(root())
      const result = autoNumber ? (autoNumberNewLine(text, start, end) ?? noteNewLine(text, start, end)) : null
      if (!result) {
        document.execCommand('insertLineBreak')
        update()
        return
      }
      apply(result)
    },
    /** 游標在備註行的記號之後按 Backspace：移除記號；刪除範圍碰到隱藏的文字樣式標籤：只刪看得到的字。回傳是否已處理 */
    backspace(): boolean {
      if (done) return false
      const [start, end] = units(currentRange())
      const text = unitText(root())
      const result = styledBackspace(text, start, end)
      if (!result) return false
      apply(result)
      return true
    },
    /** 刪除範圍碰到隱藏的文字樣式標籤時按 Delete：只刪看得到的字，回傳是否已處理 */
    deleteForward(): boolean {
      if (done) return false
      const [start, end] = units(currentRange())
      const result = deleteKeepingTags(unitText(root()), start, end, false)
      if (!result) return false
      apply(result)
      return true
    },
    /** 選取了文字時輸入：選取範圍碰到隱藏的文字樣式標籤時，先刪看得到的字再輸入，回傳是否已處理 */
    replaceSelection(text: string): boolean {
      if (done || !clearSelectionKeepingTags()) return false
      document.execCommand('insertText', false, text)
      update()
      return true
    },
    /** 是否選取了文字（不含只有游標） */
    hasSelection(): boolean {
      if (done) return false
      const [start, end] = units(currentRange())
      return start !== end
    },
    /** 把文字色、字體大小套用到選取的文字；沒有選取時不改變，回傳 false */
    applyTextStyle(patch: TextStylePatch): boolean {
      if (done) return false
      const [start, end] = units(currentRange())
      if (start === end) return false
      const text = unitText(root())
      const result = applyTextStyle(text, start, end, patch, OBJECT_CHAR)
      root().focus({ preventScroll: true })
      if (result.text !== text) {
        // 依編輯器文字（圖片為一個字）重建內容，圖片照原順序放回
        const images = read().filter((segment) => segment.type === 'image')
        const segments: Segment[] = []
        result.text.split(OBJECT_CHAR).forEach((piece, i) => {
          if (i > 0 && images[i - 1]) segments.push(images[i - 1])
          if (piece) segments.push({ type: 'text', text: piece })
        })
        replace(segments)
      }
      const range = rangeAtUnits(root(), result.start)
      const until = rangeAtUnits(root(), result.end)
      range.setEnd(until.startContainer, until.startOffset)
      placeCaretAt(range)
      update()
      return true
    },
    indent(direction: IndentDirection) {
      if (done) return
      placeCaretAt(indentEditor(root(), currentRange(), direction))
      update()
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
      if (raw) {
        placeCaretAt(range)
        document.execCommand('insertText', false, text)
        update()
      } else insert([{ type: 'text', text }], range)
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
      const content = textToFormula(contentFromDom(range.cloneContents()))
      const text = plainText(content)
      const fileId = currentFile(store.getState()).id
      data.setData('text/plain', text)
      data.setData('text/html', payloadHtml({ kind: 'content', fileId, content }, text))
      if (cut && !clearSelectionKeepingTags()) {
        range.deleteContents()
        update()
      }
    },
    paste(data: DataTransfer) {
      clearSelectionKeepingTags()
      const range = currentRange()
      const later = (task: Promise<Segment[]>) =>
        void task.then(
          (segments) => {
            if (!done) insert(segments, range)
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
      insert(textSegments(data.getData('text/html'), data.getData('text/plain')), range)
    },
  }
}

export type ContentEditorActions = ReturnType<typeof createActions>

/**
 * 按下 Backspace 時就先交給備註記號與文字樣式標籤的規則：
 * iOS Safari 游標前是隱藏的標籤時不送出 beforeinput，只有 keydown
 */
export function backspaceKeyListener(actions: ContentEditorActions) {
  return (e: KeyboardEvent) => {
    if (e.isComposing || e.key !== 'Backspace' || e.altKey || e.metaKey || e.ctrlKey) return
    if (actions.backspace()) e.preventDefault()
  }
}

/** 刪除（含手機鍵盤的刪除鍵）與取代選取的文字時，先交給備註記號與文字樣式標籤的規則 */
export function noteBackspaceListener(actions: ContentEditorActions) {
  return (e: InputEvent) => {
    if (e.isComposing) return
    if (e.inputType === 'deleteContentBackward' && actions.backspace()) e.preventDefault()
    if (e.inputType === 'deleteContentForward' && actions.deleteForward()) e.preventDefault()
    if ((e.inputType === 'insertText' || e.inputType === 'insertReplacementText') && e.data && actions.replaceSelection(e.data)) e.preventDefault()
  }
}
