import { inlineMarkers } from '../core/inlineMarks'
import type { NoteLineRange } from '../core/noteLineEdit'
import { noteCaret, noteLineRanges } from '../core/noteLineEdit'
import { formulaRanges } from '../core/plainTextFormula'
import { rangeAtUnits } from './contentDom'
import { unitText, unitsAt } from './editorIndent'

const NAME = 'mind-formula-source'
const MARKER_NAME = 'mind-inline-marker'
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
function paintNoteLines(root: HTMLElement, lines: NoteLineRange[], length: number) {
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
  /** 只有記號的行（記號不佔寬度也沒有高度）：用行尾的換行；最後一行用上一行往下一行 */
  const markerOnlyBox = ([start, end]: [number, number]): [number, number] | null => {
    if (end < length) return lineBox(end)
    const previous = start > 0 ? lineBox(start - 1) : null
    return previous ? [previous[1], 2 * previous[1] - previous[0]] : lineBox(start)
  }
  for (const { line, marker } of lines) {
    const only = marker[1] === line[1] ? markerOnlyBox(line) : null
    const first = only ?? lineBox(marker[1])
    const last = only ?? lineBox(line[1] - 1)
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

/** 編輯器中包住備註記號的元素（不佔寬度，樣式見 index.css） */
const markerSpans = (root: HTMLElement) => Array.from(root.querySelectorAll<HTMLElement>('[data-note-marker]'))

/** 選取範圍的兩端（編輯器單位）；不在編輯器內時回傳 null */
function selectionUnits(root: HTMLElement): [number, number] | null {
  const selection = window.getSelection()
  if (!selection?.anchorNode || !selection.focusNode) return null
  if (!root.contains(selection.anchorNode) || !root.contains(selection.focusNode)) return null
  return [unitsAt(root, selection.anchorNode, selection.anchorOffset), unitsAt(root, selection.focusNode, selection.focusOffset)]
}

/** 以元素包住每個備註行的記號；已包好時不動 DOM（輸入法組字中不改動） */
function wrapNoteMarkers(root: HTMLElement, lines: NoteLineRange[]) {
  const spans = markerSpans(root)
  const same =
    spans.length === lines.length &&
    spans.every((span, i) => {
      const start = unitsAt(root, span, 0)
      const [from, to] = lines[i].marker
      return start === from && start + unitText(span).length === to
    })
  if (same || composing) return
  const selected = selectionUnits(root)
  for (const span of spans) span.replaceWith(...span.childNodes)
  root.normalize()
  for (const { marker } of [...lines].reverse()) {
    const span = document.createElement('span')
    span.dataset.noteMarker = ''
    try {
      unitRange(root, marker).surroundContents(span)
    } catch {
      // 記號跨越不同節點時不包住（照常顯示）
    }
  }
  if (!selected) return
  const anchor = rangeAtUnits(root, selected[0])
  const focus = rangeAtUnits(root, selected[1])
  window.getSelection()!.setBaseAndExtent(anchor.startContainer, anchor.startOffset, focus.startContainer, focus.startOffset)
  skipNoteMarker(root)
}

/** 輸入法組字中（不改動 DOM，組字結束後再整理） */
let composing = false
/** 最後一個按鍵是不加 Shift 的 ←（游標從行首往左移入記號） */
let movingLeft = false

/** 游標（沒有選取）落在備註記號內時移到記號之後（規則見 core/noteLineEdit 的 noteCaret） */
function skipNoteMarker(root: HTMLElement) {
  const selection = window.getSelection()
  if (!selection?.isCollapsed) return
  const selected = selectionUnits(root)
  if (!selected) return
  const target = noteCaret(unitText(root), selected[0], movingLeft)
  const range = target === null ? null : rangeAtUnits(root, target)
  // 位置在記號元素內（記號之後）時改放在元素外，輸入的字才不會進入記號元素
  const span = markerSpans(root).find((span) => span.contains(range ? range.startContainer : selection.anchorNode))
  if (span) {
    const next = span.nextSibling
    if (next instanceof Text) selection.collapse(next, 0)
    else selection.collapse(span.parentNode!, Array.from(span.parentNode!.childNodes).indexOf(span) + 1)
  } else if (range) selection.collapse(range.startContainer, range.startOffset)
}

const onSelectionChange = () => {
  for (const root of roots) skipNoteMarker(root)
  movingLeft = false
}
/** 輸入前再調整一次（selectionchange 是非同步的，點擊後立刻輸入時還沒調整） */
const onBeforeInput = () => {
  movingLeft = false
  for (const root of roots) skipNoteMarker(root)
}
const onKeyDown = (e: KeyboardEvent) => {
  movingLeft = e.key === 'ArrowLeft' && !e.shiftKey
}
const onCompositionStart = () => {
  composing = true
}
const onCompositionEnd = () => {
  composing = false
  refresh()
}
const listeners: [string, EventListener][] = [
  ['selectionchange', onSelectionChange],
  ['beforeinput', onBeforeInput],
  ['keydown', onKeyDown as EventListener],
  ['compositionstart', onCompositionStart],
  ['compositionend', onCompositionEnd],
]

/** 正在標示的編輯器（節點與編輯面板可能同時開著） */
const roots = new Set<HTMLElement>()

/** 編輯器大小改變（換行位置改變）時重畫備註行 */
const resize = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => refresh())

function refresh() {
  const formulas: Range[] = []
  const markers: Range[] = []
  for (const root of roots) {
    if (!root.isConnected) {
      roots.delete(root)
      resize?.unobserve(root)
      continue
    }
    const text = unitText(root)
    const lines = noteLineRanges(text)
    wrapNoteMarkers(root, lines)
    paintNoteLines(root, lines, text.length)
    for (const run of textRuns(root)) {
      const ranges = formulaRanges(run.text)
      formulas.push(...ranges.map((range) => toRange(run, range)))
      markers.push(...markerRanges(run.text, ranges).map((range) => toRange(run, range)))
    }
  }
  CSS.highlights.set(NAME, new Highlight(...formulas))
  CSS.highlights.set(MARKER_NAME, new Highlight(...markers))
}

/** 標示編輯器中會轉為公式的 $...$ 文字、行內格式的記號，以及備註行（隱藏開頭的 >） */
export function highlightFormulas(root: HTMLElement) {
  if (!supported()) return
  if (!roots.has(root)) resize?.observe(root)
  if (roots.size === 0) for (const [type, listener] of listeners) document.addEventListener(type, listener, true)
  roots.add(root)
  refresh()
}

/** 停止標示該編輯器；沒有指定時全部清除 */
export function clearFormulaHighlight(root?: HTMLElement) {
  if (!supported()) return
  for (const target of root ? [root] : [...roots]) {
    roots.delete(target)
    resize?.unobserve(target)
    paintNoteLines(target, [], 0)
    for (const span of markerSpans(target)) span.replaceWith(...span.childNodes)
  }
  if (roots.size > 0) {
    refresh()
    return
  }
  CSS.highlights.delete(NAME)
  CSS.highlights.delete(MARKER_NAME)
  for (const [type, listener] of listeners) document.removeEventListener(type, listener, true)
}
