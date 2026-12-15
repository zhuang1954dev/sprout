import { inlineMarkers, parseTextStyle, textStyleSpans } from '../core/inlineMarks'
import type { NoteLineRange } from '../core/noteLineEdit'
import { noteLineRanges } from '../core/noteLineEdit'
import { formulaRanges } from '../core/plainTextFormula'
import { rangeAtUnits } from './contentDom'
import { OBJECT_CHAR, unitText, unitsAt } from './editorIndent'

const NAME = 'mind-formula-source'
const MARKER_NAME = 'mind-inline-marker'
const NOTE_MARKER_NAME = 'mind-note-marker'
/** 備註行左邊框的寬度 */
const NOTE_BORDER = 3

const supported = () => typeof Highlight !== 'undefined' && 'highlights' in CSS

interface Run {
  text: string
  /** 每個文字節點在 text 中的起點 */
  parts: { node: Text; start: number }[]
}

/** 依圖片切成連續的文字段（換行算一個字），公式不會跨過圖片 */
function textRuns(root: HTMLElement): Run[] {
  const runs: Run[] = []
  let run: Run = { text: '', parts: [] }
  const breakRun = () => {
    if (run.parts.length > 0) runs.push(run)
    run = { text: '', parts: [] }
  }
  const walk = (node: Node) => {
    if (node instanceof Text) {
      run.parts.push({ node, start: run.text.length })
      run.text += node.data
    } else if (node instanceof HTMLElement) {
      if (node.dataset.assetId !== undefined) breakRun()
      else if (node.tagName === 'BR') run.text += '\n'
      else node.childNodes.forEach(walk)
    }
  }
  root.childNodes.forEach(walk)
  breakRun()
  return runs
}

function boundary(run: Run, index: number, end: boolean): [Text, number] {
  const part = run.parts.findLast(({ node, start }) =>
    end ? start < index && index <= start + node.data.length : start <= index && index < start + node.data.length,
  )!
  return [part.node, index - part.start]
}

function toRange(run: Run, [start, end]: [number, number]): Range {
  const range = document.createRange()
  range.setStart(...boundary(run, start, false))
  range.setEnd(...boundary(run, end, true))
  return range
}

/** 公式以外的文字中，行內格式記號的範圍（格式不跨公式） */
function markerRanges(text: string, formulas: [number, number][]): [number, number][] {
  const result: [number, number][] = []
  let from = 0
  for (const [start, end] of [...formulas, [text.length, text.length] as [number, number]]) {
    const piece = text.slice(from, start)
    for (const [a, b] of inlineMarkers(piece)) result.push([from + a, from + b])
    from = end
  }
  return result
}

/** 編輯器中 [start, end]（編輯器單位）的範圍 */
function unitRange(root: HTMLElement, [start, end]: [number, number]): Range {
  const range = rangeAtUnits(root, start)
  const until = rangeAtUnits(root, end)
  range.setEnd(until.startContainer, until.startOffset)
  return range
}

const fill = (color: string) => `linear-gradient(${color}, ${color})`

/** 以背景畫出備註行的底色與左邊框（橫跨整個編輯器寬度，隨內容捲動） */
function paintNoteLines(root: HTMLElement, lines: NoteLineRange[]) {
  const box = root.getBoundingClientRect()
  const scale = root.offsetWidth > 0 ? box.width / root.offsetWidth : 1
  const lineHeight = parseFloat(getComputedStyle(root).lineHeight)
  const images: string[] = []
  const positions: string[] = []
  const sizes: string[] = []
  /** 某個字所在的視覺行，回傳 [上緣, 下緣]（編輯器座標）；取最後一個矩形，避開 Safari 在上一行行尾多給的矩形 */
  const lineBox = (at: number): [number, number] | null => {
    const rects = unitRange(root, [at, at + 1]).getClientRects()
    const rect = rects[rects.length - 1]
    if (!rect) return null
    const half = Number.isNaN(lineHeight) ? rect.height / scale / 2 : lineHeight / 2
    const middle = ((rect.top + rect.bottom) / 2 - box.top) / scale - root.clientTop + root.scrollTop
    return [middle - half, middle + half]
  }
  // 隱藏的樣式標籤量不到位置：改量標籤外第一個與最後一個字
  const tags = styleSpans(unitText(root)).flatMap(({ open, close }) => [open, close])
  const visible = (at: number, step: 1 | -1) => {
    let position = at
    for (let tag = tags.find(([a, b]) => a <= position && position < b); tag; tag = tags.find(([a, b]) => a <= position && position < b)) {
      position = step === 1 ? tag[1] : tag[0] - 1
    }
    return position
  }
  for (const { line } of lines) {
    const first = lineBox(visible(line[0], 1))
    const last = lineBox(visible(line[1] - 1, -1))
    if (!first || !last) continue
    const top = first[0]
    const height = last[1] - top
    images.push(fill('var(--color-note-line-border)'), fill('var(--color-note-line)'))
    positions.push(`0 ${top}px`, `0 ${top}px`)
    sizes.push(`${NOTE_BORDER}px ${height}px`, `100% ${height}px`)
  }
  root.style.backgroundImage = images.join(', ')
  root.style.backgroundPosition = positions.join(', ')
  root.style.backgroundSize = sizes.join(', ')
  root.style.backgroundRepeat = images.length > 0 ? 'no-repeat' : ''
  root.style.backgroundAttachment = images.length > 0 ? 'local' : ''
}

/** 編輯器中包住備註行的區塊元素（不含行尾換行；樣式見 index.css） */
const lineBlocks = (root: HTMLElement) => Array.from(root.querySelectorAll<HTMLElement>('[data-note-line]'))

/** 選取範圍的兩端（編輯器單位）；不在編輯器內時回傳 null */
function selectionUnits(root: HTMLElement): [number, number] | null {
  const selection = window.getSelection()
  if (!selection?.anchorNode || !selection.focusNode) return null
  if (!root.contains(selection.anchorNode) || !root.contains(selection.focusNode)) return null
  return [unitsAt(root, selection.anchorNode, selection.anchorOffset), unitsAt(root, selection.focusNode, selection.focusOffset)]
}

/** 每個備註行（不含行尾換行）以區塊元素包住，自動換行的部分才能縮排；已包好時不動 DOM，輸入法組字中不改動 */
function wrapNoteLines(root: HTMLElement, lines: NoteLineRange[]) {
  const blocks = lineBlocks(root)
  const same =
    blocks.length === lines.length &&
    blocks.every((block, i) => {
      const start = unitsAt(root, block, 0)
      const [from, to] = lines[i].line
      return start === from && start + unitText(block).length === to
    })
  if (same || composing) return
  const selected = selectionUnits(root)
  unwrapNoteLines(root)
  for (const { line } of [...lines].reverse()) {
    const block = document.createElement('span')
    block.dataset.noteLine = ''
    try {
      unitRange(root, line).surroundContents(block)
    } catch {
      // 備註行跨越其他元素時不包住（換行的部分不縮排）
    }
  }
  if (!selected) return
  const anchor = rangeAtUnits(root, selected[0])
  const focus = rangeAtUnits(root, selected[1])
  window.getSelection()!.setBaseAndExtent(anchor.startContainer, anchor.startOffset, focus.startContainer, focus.startOffset)
}

/** 移除備註行區塊的元素，只留下內容 */
function unwrapNoteLines(root: HTMLElement) {
  for (const block of lineBlocks(root)) block.replaceWith(...block.childNodes)
  root.normalize()
}

/** 備註行區塊的左邊留白與負的首行縮排都設為該行記號的寬度：第一行文字位置不變，自動換行的部分與它對齊 */
function indentNoteLines(root: HTMLElement, lines: NoteLineRange[]) {
  const scale = root.offsetWidth > 0 ? root.getBoundingClientRect().width / root.offsetWidth : 1
  const blocks = lineBlocks(root)
  if (blocks.length !== lines.length) return
  blocks.forEach((block, i) => {
    // 在區塊內的第一個文字節點量記號：從編輯器位置換算的範圍可能從上一行行尾開始，Safari 量到的寬度會包含上一行
    const text = document.createTreeWalker(block, NodeFilter.SHOW_TEXT).nextNode() as Text | null
    if (!text) return
    const marker = document.createRange()
    marker.setStart(text, 0)
    marker.setEnd(text, Math.min(lines[i].marker[1] - lines[i].marker[0], text.data.length))
    const width = `${marker.getBoundingClientRect().width / scale}px`
    if (block.style.paddingLeft === width) return
    block.style.paddingLeft = width
    block.style.textIndent = `-${width}`
  })
}

/** 一組文字樣式標籤在編輯器中的位置（編輯器單位） */
interface StyleSpan {
  open: [number, number]
  close: [number, number]
  raw: string
}

/** 編輯器文字中的文字樣式標籤（標籤不跨圖片、不在公式中） */
function styleSpans(text: string): StyleSpan[] {
  const result: StyleSpan[] = []
  let from = 0
  for (const piece of text.split(OBJECT_CHAR)) {
    let start = 0
    for (const [a, b] of [...formulaRanges(piece), [piece.length, piece.length] as [number, number]]) {
      const shift = from + start
      for (const { open, close, raw } of textStyleSpans(piece.slice(start, a))) {
        result.push({ open: [open[0] + shift, open[1] + shift], close: [close[0] + shift, close[1] + shift], raw })
      }
      start = b
    }
    from += piece.length + 1
  }
  return result
}

/** 隱藏的標籤（data-style-tag）與套用樣式的文字（data-styled） */
const styleElements = (root: HTMLElement) => Array.from(root.querySelectorAll<HTMLElement>('[data-style-tag], [data-styled]'))

/** 已包好的元素和標籤位置一致（標籤內的文字都在套用樣式的元素裡）時不必重包 */
function stylesIntact(root: HTMLElement, spans: StyleSpan[]): boolean {
  const tags = Array.from(root.querySelectorAll<HTMLElement>('[data-style-tag]'))
  const styled = root.querySelectorAll<HTMLElement>('[data-styled]')
  if (tags.length !== spans.length * 2 || styled.length !== spans.length) return false
  const expected = spans.flatMap(({ open, close }) => [open, close]).sort((a, b) => a[0] - b[0])
  const placed = tags.every((tag, i) => unitsAt(root, tag, 0) === expected[i][0] && (tag.textContent ?? '').length === expected[i][1] - expected[i][0])
  return placed && Array.from(styled).every((el) => el.previousSibling instanceof HTMLElement && el.previousSibling.dataset.styleTag !== undefined && el.nextSibling instanceof HTMLElement && el.nextSibling.dataset.styleTag !== undefined)
}

function unwrapStyles(root: HTMLElement) {
  const elements = styleElements(root)
  if (elements.length === 0) return
  for (const el of elements.reverse()) el.replaceWith(...el.childNodes)
  root.normalize()
}

function wrapIn(root: HTMLElement, range: [number, number], el: HTMLElement) {
  try {
    unitRange(root, range).surroundContents(el)
  } catch {
    // 範圍跨越其他元素時不包住（標籤照原文顯示）
  }
}

/** 標籤隱藏、不佔寬度、游標不停在裡面；標籤內的文字以設定的顏色與大小顯示（內層先包） */
function wrapStyles(root: HTMLElement, spans: StyleSpan[]) {
  for (const { open, close, raw } of [...spans].reverse()) {
    for (const range of [close, open]) {
      const tag = document.createElement('span')
      tag.dataset.styleTag = ''
      tag.contentEditable = 'false'
      tag.hidden = true
      wrapIn(root, range, tag)
    }
    const style = parseTextStyle(raw)
    const styled = document.createElement('span')
    styled.dataset.styled = ''
    if (style.color) styled.style.color = style.color
    if (style.fontSize) styled.style.fontSize = `${style.fontSize}px`
    wrapIn(root, [open[1], close[0]], styled)
  }
}

/** 輸入法組字中（不改動 DOM，組字結束後再整理） */
let composing = false
const onCompositionStart = () => {
  composing = true
}
const onCompositionEnd = () => {
  composing = false
  refresh()
}

/** 正在標示的編輯器（節點與編輯面板可能同時開著） */
const roots = new Set<HTMLElement>()

/** 編輯器大小改變（換行位置改變）時重畫備註行 */
const resize = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => refresh())

function refresh() {
  const formulas: Range[] = []
  const markers: Range[] = []
  const noteMarkers: Range[] = []
  for (const root of roots) {
    if (!root.isConnected) {
      roots.delete(root)
      resize?.unobserve(root)
      continue
    }
    const text = unitText(root)
    const spans = styleSpans(text)
    const rewrap = !composing && !stylesIntact(root, spans)
    const selected = rewrap ? selectionUnits(root) : null
    if (rewrap) unwrapStyles(root)
    const lines = noteLineRanges(text)
    wrapNoteLines(root, lines)
    indentNoteLines(root, lines)
    noteMarkers.push(...lines.map(({ marker }) => unitRange(root, marker)))
    if (rewrap) {
      wrapStyles(root, spans)
      if (selected) {
        const anchor = rangeAtUnits(root, selected[0])
        const focus = rangeAtUnits(root, selected[1])
        window.getSelection()!.setBaseAndExtent(anchor.startContainer, anchor.startOffset, focus.startContainer, focus.startOffset)
      }
    }
    paintNoteLines(root, lines)
    for (const run of textRuns(root)) {
      const ranges = formulaRanges(run.text)
      formulas.push(...ranges.map((range) => toRange(run, range)))
      markers.push(...markerRanges(run.text, ranges).map((range) => toRange(run, range)))
    }
  }
  CSS.highlights.set(NAME, new Highlight(...formulas))
  CSS.highlights.set(MARKER_NAME, new Highlight(...markers))
  CSS.highlights.set(NOTE_MARKER_NAME, new Highlight(...noteMarkers))
}

/** 標示編輯器中會轉為公式的 $...$ 文字、行內格式的記號，以及備註行（隱藏開頭的 >） */
export function highlightFormulas(root: HTMLElement) {
  if (!supported()) return
  if (!roots.has(root)) resize?.observe(root)
  if (roots.size === 0) {
    document.addEventListener('compositionstart', onCompositionStart, true)
    document.addEventListener('compositionend', onCompositionEnd, true)
  }
  roots.add(root)
  refresh()
}

/** 停止標示該編輯器；沒有指定時全部清除 */
export function clearFormulaHighlight(root?: HTMLElement) {
  if (!supported()) return
  for (const target of root ? [root] : [...roots]) {
    roots.delete(target)
    resize?.unobserve(target)
    paintNoteLines(target, [])
    unwrapStyles(target)
    unwrapNoteLines(target)
  }
  if (roots.size > 0) {
    refresh()
    return
  }
  CSS.highlights.delete(NAME)
  CSS.highlights.delete(MARKER_NAME)
  CSS.highlights.delete(NOTE_MARKER_NAME)
  document.removeEventListener('compositionstart', onCompositionStart, true)
  document.removeEventListener('compositionend', onCompositionEnd, true)
}
