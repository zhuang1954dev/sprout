import type { Anchor, LineGroup } from '../core/lineSync'
import { contentLines, documentNodeRanges, groupLines, lineOfSegment } from '../core/lineSync'
import type { Segment } from '../core/model'
import { ZERO_WIDTH_SPACE } from './contentDom'

/** 把畫面座標換成捲動區內容的高度 */
const offsetIn = (scroller: HTMLElement) => scroller.scrollTop - scroller.getBoundingClientRect().top

/** 文字範圍只有字的高度，上下補成整個行高 */
function lineBox(rect: DOMRect, element: Element): { top: number; bottom: number } {
  const extra = Math.max(0, parseFloat(getComputedStyle(element).lineHeight) - rect.height) / 2 || 0
  return { top: rect.top - extra, bottom: rect.bottom + extra }
}

/** 編輯區各行開頭的範圍：內容為文字節點、換行元素與圖片 */
export function lineStarts(editor: HTMLElement): Range[] {
  const at = (node: Node, offset: number) => {
    const range = document.createRange()
    range.setStart(node, offset)
    return range
  }
  const starts = [at(editor, 0)]
  const childAt = (node: Node) => [...node.parentNode!.childNodes].indexOf(node as ChildNode)
  // 換行的判斷同 contentFromDom：瀏覽器自己插入的 <div>、<br> 也算換行
  let filled = false
  const walk = (node: Node) => {
    if (node instanceof Text) {
      for (let i = node.data.indexOf('\n'); i !== -1; i = node.data.indexOf('\n', i + 1)) starts.push(at(node, i + 1))
      filled ||= node.data.replaceAll(ZERO_WIDTH_SPACE, '') !== ''
      return
    }
    if (!(node instanceof HTMLElement)) return
    if (node.dataset.latex !== undefined || node.dataset.assetId !== undefined) {
      filled = true
    } else if (node.tagName === 'BR') {
      if (node === editor.lastChild) return
      starts.push(at(node.parentNode!, childAt(node) + 1))
      filled = true
    } else {
      if ((node.tagName === 'DIV' || node.tagName === 'P') && filled) starts.push(at(node, 0))
      node.childNodes.forEach(walk)
    }
  }
  editor.childNodes.forEach(walk)
  // 結尾的單一換行是瀏覽器補的佔位，不是一行（同 contentFromDom）
  if (editor.lastChild instanceof Text && editor.lastChild.data.endsWith('\n')) starts.pop()
  return starts
}

/** 整張 Markdown 的渲染結果中各行的位置：rows 依序對應 ranges 中的節點 */
export function documentAnchors(scroller: HTMLElement, lines: string[], nodes: { content: Segment[]; note?: Segment[] }[]): Anchor[] {
  const rows = [...scroller.querySelectorAll('[data-document-node]')]
  const offset = offsetIn(scroller)
  return documentNodeRanges(lines).flatMap(([start, end], i) => {
    const row = rows[i]
    if (!row || !nodes[i]) return []
    const inside = renderedAnchors(scroller, row, nodes[i].content, nodes[i].note ?? [], groupLines(lines, start, end))
    if (inside.some((anchor) => anchor.line === start)) return inside
    const { top, bottom } = row.getBoundingClientRect()
    return [{ line: start, top: top + offset, bottom: bottom + offset }, ...inside]
  })
}

/** 編輯區中每一行的位置（軟性折行算在同一行） */
export function editorAnchors(scroller: HTMLElement, editor: HTMLElement): Anchor[] {
  const starts = lineStarts(editor)
  const offset = offsetIn(scroller)
  let previousBottom = editor.getBoundingClientRect().top
  return starts.map((start, line) => {
    const range = start.cloneRange()
    const next = starts[line + 1]
    if (next) range.setEnd(next.startContainer, next.startOffset)
    else range.setEnd(editor, editor.childNodes.length)
    const rects = [...range.getClientRects()].filter((rect) => rect.height > 0).map((rect) => lineBox(rect, editor))
    const top = rects.length ? Math.min(...rects.map((rect) => rect.top)) : previousBottom
    const bottom = rects.length ? Math.max(...rects.map((rect) => rect.bottom)) : top
    previousBottom = bottom
    return { line, top: top + offset, bottom: bottom + offset }
  })
}

/** 游標（或選取的起點）在編輯區的第幾行；不在編輯區時為 null */
export function caretLine(editor: HTMLElement): number | null {
  const selection = window.getSelection()
  if (!selection?.focusNode || !editor.contains(selection.focusNode)) return null
  const caret = document.createRange()
  caret.setStart(selection.focusNode, selection.focusOffset)
  return lineStarts(editor).findLastIndex((start) => start.compareBoundaryPoints(Range.START_TO_START, caret) <= 0)
}

/** 備註框以外（note 為 true 時為備註框內）的各段畫面位置與它在內容中的行 */
function pieceRects(root: Element, content: Segment[], note: boolean): { line: number; rect: DOMRect }[] {
  return [...root.querySelectorAll<HTMLElement>('[data-segment]')]
    .filter((el) => (el.closest('.mind-note-box') !== null) === note)
    .flatMap((el) => {
      const segment = Number(el.dataset.segment)
      const raws = [...el.querySelectorAll<HTMLElement>('[data-raw]')]
      if (raws.length === 0) return [{ line: lineOfSegment(content, segment, 0), rect: el.getBoundingClientRect() }]
      return raws.flatMap((raw) => {
        const text = raw.firstChild
        if (!(text instanceof Text)) return []
        let from = 0
        return text.data.split('\n').flatMap((part) => {
          const start = from
          from += part.length + 1
          if (!part) return []
          const range = document.createRange()
          range.setStart(text, start)
          range.setEnd(text, start + part.length)
          const line = lineOfSegment(content, segment, Number(raw.dataset.raw) + start)
          return [...range.getClientRects()].map((rect) => ({ line, rect }))
        })
      })
    })
}

/**
 * 渲染結果中各行的位置。root 中畫的是 content（note 時為備註框中的內容），
 * 內容中第 n 個有文字的行對應原始文字的 sources[n] 行
 */
function groupAnchors(scroller: HTMLElement, root: Element, content: Segment[], sources: number[], note: boolean): Anchor[] {
  const filled = contentLines(content).flatMap((line, i) => (line.trim() ? [i] : []))
  const offset = offsetIn(scroller)
  return pieceRects(root, content, note).flatMap(({ line, rect }) => {
    const source = sources[filled.indexOf(line)]
    if (source === undefined) return []
    const box = lineBox(rect, root)
    return [{ line: source, top: box.top + offset, bottom: box.bottom + offset }]
  })
}

export const renderedAnchors = (scroller: HTMLElement, root: Element, body: Segment[], note: Segment[], lines: LineGroup): Anchor[] => [
  ...groupAnchors(scroller, root, body, lines.body, false),
  ...groupAnchors(scroller, root, note, lines.note, true),
]

/** 捲動區中的內容（不含目前行的底色） */
export const contentChildren = (scroller: HTMLElement) => [...scroller.children].filter((child) => !child.hasAttribute('data-line-band'))

/** 內容最後的位置，讓兩邊的結尾互相對應 */
export function endAnchor(scroller: HTMLElement, lines: number, last = contentChildren(scroller).at(-1)): Anchor {
  const bottom = last ? last.getBoundingClientRect().bottom + offsetIn(scroller) : 0
  return { line: lines, top: bottom, bottom }
}
