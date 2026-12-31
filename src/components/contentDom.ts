import { normalizeContent } from '../core/content'
import { parseInline } from '../core/inlineMarks'
import type { Segment, TextAlign } from '../core/model'
import type { CodeBlock, ContentPiece, TableBlock, TableCell } from '../core/table'
import { contentBlocks, parseCellInline } from '../core/table'
import { renderFormula } from './formula'

export const ZERO_WIDTH_SPACE = '​'

function escapeHtml(text: string): string {
  return text.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)
}

/** 結尾是換行時需要補一個零寬字元，最後一行才有高度 */
export function needsTrailingFiller(content: Segment[]): boolean {
  const last = content[content.length - 1]
  return last?.type === 'text' && last.text.endsWith('\n')
}

const MARK_TAGS = { bold: 'strong', italic: 'em', strike: 's', code: 'code class="rounded-xs bg-code px-0.5 font-mono text-[0.92em]"' } as const

/** 行內公式的 class（節點顯示與量測共用） */
export const FORMULA_CLASS = 'inline-block leading-[normal] whitespace-nowrap'
/** 區塊公式的 class（節點顯示與量測共用）：獨佔一行，跟著節點（或儲存格）對齊 */
export const DISPLAY_FORMULA_CLASS = 'mind-display-formula block leading-[normal] whitespace-nowrap [&_.katex-display]:[text-align:inherit]! [&_.katex-display>.katex]:[text-align:inherit]!'

/** 公式顯示用的 class 與 HTML */
export function formulaView(latex: string, display = false, render = renderFormula): { className: string; html: string } {
  return { className: display ? DISPLAY_FORMULA_CLASS : FORMULA_CLASS, html: render(latex, display) }
}

/** 程式碼區塊的 class（節點顯示與量測共用）：等寬字型、淺灰底色、不自動換行、固定靠左；寬度至少撐滿節點，最長的一行放不下時加寬 */
export const CODE_CLASS = 'mind-code m-0 block w-max min-w-full rounded-xs bg-code px-0.5 text-left font-mono text-[0.92em] whitespace-pre'

/** 程式碼區塊中的片段原樣顯示：公式寫成原始碼，圖片照常顯示（回傳 null） */
export function codeText(segment: Segment): string | null {
  if (segment.type === 'text') return segment.text
  if (segment.type === 'formula') return segment.display ? `$$${segment.latex}$$` : `$${segment.latex}$`
  return null
}

function codeHtml({ pieces }: CodeBlock): string {
  const html = pieces
    .map(({ segment, offset }) => {
      const text = codeText(segment)
      return text === null ? contentToHtml([segment]) : `<span class="mind-text"><span data-raw="${offset}">${escapeHtml(text)}</span></span>`
    })
    .join('')
  return `<span class="${CODE_CLASS}">${html || ZERO_WIDTH_SPACE}</span>`
}

/** 表格的 class（節點顯示與量測共用）；隨文字排列，跟著節點對齊 */
export const TABLE_CLASS = 'mind-table inline-table border-collapse align-top'
const CELL_ALIGNS: Record<TextAlign, string> = { left: 'text-left', center: 'text-center', right: 'text-right' }

/** 表格儲存格的 class；標題列加底色與粗體 */
export function cellClass(align: TextAlign, header: boolean): string {
  return `border border-solid border-table-line px-2 py-0.5 align-top ${CELL_ALIGNS[align]} ${header ? 'bg-code font-semibold' : 'font-normal'}`
}

/** 文字中的行內 Markdown 轉為顯示用 HTML；每段文字標上在原始文字中的起點（data-raw，從 base 起算）；cell 為表格儲存格中的文字 */
export function inlineHtml(text: string, base = 0, cell = false): string {
  return (cell ? parseCellInline(text) : parseInline(text))
    .map((leaf) => {
      let html = `<span data-raw="${base + leaf.start}">${escapeHtml(leaf.text)}</span>`
      for (const mark of [...leaf.marks].reverse()) {
        const tag = MARK_TAGS[mark]
        html = `<${tag}>${html}</${tag.split(' ')[0]}>`
      }
      if (leaf.link) html = `<span class="mind-link cursor-pointer underline" data-href="${escapeHtml(leaf.link)}">${html}</span>`
      return html
    })
    .join('')
}

const isDisplay = (segment: Segment | undefined) => segment?.type === 'formula' && segment.display === true

/**
 * 顯示用的片段：區塊公式獨佔一行，前面文字結尾的空白、後面文字開頭的空白與一個換行不顯示
 * （例：`面積 $$x$$ 公分` 與 `$$x$$` 換行「公分」都顯示為公式在中間、文字各自一行，沒有多出的空白與空行）
 */
export function displayPieces(pieces: ContentPiece[]): ContentPiece[] {
  return pieces.map((piece, i) => {
    const { segment } = piece
    if (segment.type !== 'text') return piece
    let { text } = segment
    let { offset } = piece
    if (isDisplay(pieces[i - 1]?.segment)) {
      const lead = /^[ \t]*\n?/.exec(text)![0].length
      text = text.slice(lead)
      offset += lead
    }
    if (isDisplay(pieces[i + 1]?.segment)) text = text.replace(/[ \t]+$/, '')
    return text === segment.text ? piece : { ...piece, segment: { type: 'text', text }, offset }
  })
}

const piecesHtml = (pieces: ContentPiece[], cell = false) =>
  displayPieces(pieces)
    .map(({ segment, offset }) =>
      segment.type === 'text' ? `<span class="mind-text">${inlineHtml(segment.text, offset, cell)}</span>` : contentToHtml([segment]),
    )
    .join('')

function tableHtml({ aligns, header, rows }: TableBlock): string {
  const cells = (list: TableCell[], tag: 'th' | 'td') =>
    list.map((cell, i) => `<${tag} class="${cellClass(aligns[i], tag === 'th')}">${piecesHtml(cell.pieces, true) || ZERO_WIDTH_SPACE}</${tag}>`).join('')
  const body = rows.map((row) => `<tr>${cells(row.cells, 'td')}</tr>`).join('')
  return `<table class="${TABLE_CLASS}"><tbody><tr>${cells(header.cells, 'th')}</tr>${body}</tbody></table>`
}

/**
 * 內容轉 HTML（量測與編輯器使用）；公式與圖片為不可編輯的區塊。
 * formatted 時文字依行內 Markdown 與表格顯示（與節點顯示相同），否則為原始文字（編輯器）
 */
export function contentToHtml(content: Segment[], { filler = false, formatted = false } = {}): string {
  const html = formatted
    ? contentBlocks(content)
        .map((block) => (block.type === 'table' ? tableHtml(block) : block.type === 'code' ? codeHtml(block) : piecesHtml(block.pieces)))
        .join('')
    : content
        .map((segment) => {
          switch (segment.type) {
            case 'text':
              return escapeHtml(segment.text)
            case 'formula': {
              const { className, html } = formulaView(segment.latex, segment.display)
              return `<span class="${className}" contenteditable="false" data-latex="${escapeHtml(segment.latex)}"${segment.display ? ' data-display=""' : ''}>${html}</span>`
            }
            case 'image': {
              const width = Number(segment.width)
              const height = Number(segment.height)
              return `<span class="mind-image inline-block align-middle [&>img]:pointer-events-none [&>img]:block [&>img]:h-full [&>img]:w-full" contenteditable="false" data-asset-id="${escapeHtml(segment.assetId)}" data-width="${width}" data-height="${height}" style="width:${width}px;height:${height}px"></span>`
            }
          }
        })
        .join('')
  return filler && needsTrailingFiller(content) ? html + ZERO_WIDTH_SPACE : html
}

/** 最後一個沒有子節點的節點；略過空的文字節點（包住備註行時會留在區塊後面） */
function lastLeaf(node: Node): Node | null {
  for (const child of Array.from(node.childNodes).reverse()) {
    if (child.nodeType === Node.TEXT_NODE && !child.textContent) continue
    const leaf = child.lastChild ? lastLeaf(child) : child
    if (leaf) return leaf
  }
  return null
}

/** 從編輯器 DOM 讀回內容 */
export function contentFromDom(root: Node, { editor = false } = {}): Segment[] {
  const segments: Segment[] = []
  // 編輯器結尾的單一 \n 不顯示成一行，是瀏覽器補的佔位
  const placeholder = editor ? lastLeaf(root) : null
  const pushText = (text: string) => {
    const clean = text.replaceAll(ZERO_WIDTH_SPACE, '')
    if (clean) segments.push({ type: 'text', text: clean })
  }
  const walk = (node: Node) => {
    if (node.nodeType === Node.TEXT_NODE) {
      const text = node.textContent ?? ''
      pushText(node === placeholder && text.endsWith('\n') ? text.slice(0, -1) : text)
      return
    }
    if (!(node instanceof HTMLElement)) return
    const { latex, display, assetId, width, height } = node.dataset
    if (latex !== undefined) {
      segments.push(display !== undefined ? { type: 'formula', latex, display: true } : { type: 'formula', latex })
      return
    }
    if (assetId !== undefined) {
      segments.push({ type: 'image', assetId, width: Number(width), height: Number(height) })
      return
    }
    if (node.tagName === 'BR') {
      // 最後一個 <br> 是瀏覽器為了顯示空行補上的佔位元素
      if (node !== root.lastChild) pushText('\n')
      return
    }
    if ((node.tagName === 'DIV' || node.tagName === 'P') && segments.length > 0) pushText('\n')
    node.childNodes.forEach(walk)
  }
  root.childNodes.forEach(walk)
  return normalizeContent(segments)
}

/** 節點內容中的位置：第 segment 個片段的第 offset 個字；公式／圖片 offset 0 為前、1 為後 */
export interface ContentPos {
  segment: number
  offset: number
}

export function rangeFromPoint(x: number, y: number): Range | null {
  if (document.caretRangeFromPoint) return document.caretRangeFromPoint(x, y)
  const position = document.caretPositionFromPoint?.(x, y)
  if (!position) return null
  const range = document.createRange()
  range.setStart(position.offsetNode, position.offset)
  return range
}

/** 格式化文字（.mind-text）中的位置換算回原始文字位置 */
function rawOffsetIn(span: Element, container: Node, offset: number): number {
  if (container instanceof Text) {
    const leaf = container.parentElement?.closest<HTMLElement>('[data-raw]')
    return leaf ? Number(leaf.dataset.raw) + offset : 0
  }
  // 位置落在元素之間：取位置之前最後一段文字的結尾
  const point = document.createRange()
  point.setStart(container, offset)
  const before = [...span.querySelectorAll<HTMLElement>('[data-raw]')].filter((leaf) => point.comparePoint(leaf, 0) < 0)
  const last = before[before.length - 1]
  return last ? Number(last.dataset.raw) + (last.textContent ?? '').length : Number(span.querySelector<HTMLElement>('[data-raw]')?.dataset.raw ?? 0)
}

/** 表格中點到的位置：點到內容時為該處，點到空白處時為儲存格的內容結尾，空白儲存格為開頭 */
function tablePosAt(cell: HTMLElement, range: Range, x: number): ContentPos {
  const inside = range.startContainer instanceof Element ? range.startContainer : range.startContainer.parentElement
  const pieces = cell.querySelectorAll<HTMLElement>('[data-segment]')
  const hit = inside?.closest<HTMLElement>('[data-segment]')
  const piece = hit && cell.contains(hit) ? hit : pieces[pieces.length - 1]
  if (!piece) return { segment: Number(cell.dataset.cellSegment), offset: Number(cell.dataset.cellOffset) }
  const segment = Number(piece.dataset.segment)
  if (piece.classList.contains('mind-text')) {
    return piece.contains(range.startContainer)
      ? { segment, offset: rawOffsetIn(piece, range.startContainer, range.startOffset) }
      : { segment, offset: rawOffsetIn(piece, piece, piece.childNodes.length) }
  }
  const rect = piece.getBoundingClientRect()
  return { segment, offset: x > rect.left + rect.width / 2 ? 1 : 0 }
}

/** 點擊位置對應到節點內容（NodeContent 每個片段是節點的一個子元素，以 data-segment 記住是第幾個片段；文字以 .mind-text 包住） */
export function contentPosAt(el: HTMLElement, x: number, y: number): ContentPos | null {
  const range = rangeFromPoint(x, y)
  if (!range || !el.contains(range.startContainer)) return null
  // 點到表格框線等不在儲存格內的位置時，以文字游標所在的儲存格為準
  const target = document.elementFromPoint(x, y)
  const near = target?.closest('.mind-table') ? (range.startContainer instanceof Element ? range.startContainer : range.startContainer.parentElement) : null
  const cell = target?.closest<HTMLElement>('[data-cell-segment]') ?? near?.closest<HTMLElement>('[data-cell-segment]')
  if (cell && el.contains(cell)) return tablePosAt(cell, range, x)
  const children = Array.from(el.childNodes)
  /** 有表格時一個片段會分成多個子元素，改用記住的片段編號 */
  const segmentOf = (node: Node | undefined, index: number) =>
    node instanceof HTMLElement && node.dataset.segment !== undefined ? Number(node.dataset.segment) : index
  if (range.startContainer === el) {
    const next = children[range.startOffset]
    const first = next instanceof HTMLElement && next.classList.contains('mind-table') ? next.querySelector<HTMLElement>('[data-cell-segment]') : null
    if (first) return { segment: Number(first.dataset.cellSegment), offset: Number(first.dataset.cellOffset) }
    // 點在最後的表格後面：游標放在最後一個儲存格的內容結尾
    const before = children[range.startOffset - 1]
    const cells = before instanceof HTMLElement && before.classList.contains('mind-table') ? before.querySelectorAll<HTMLElement>('[data-cell-segment]') : null
    if (cells?.length && !(next instanceof HTMLElement && next.dataset.segment !== undefined)) return tablePosAt(cells[cells.length - 1], range, x)
    const raw = next instanceof HTMLElement ? next.querySelector<HTMLElement>('[data-raw]')?.dataset.raw : undefined
    return { segment: segmentOf(next, range.startOffset), offset: Number(raw ?? 0) }
  }
  let child: Node = range.startContainer
  while (child.parentNode !== el) child = child.parentNode!
  const segment = segmentOf(child, children.indexOf(child as ChildNode))
  if (child instanceof Text) return { segment, offset: range.startOffset }
  if (child instanceof Element && child.classList.contains('mind-text')) {
    return { segment, offset: rawOffsetIn(child, range.startContainer, range.startOffset) }
  }
  const rect = (child as Element).getBoundingClientRect()
  return { segment, offset: x > rect.left + rect.width / 2 ? 1 : 0 }
}

/** 編輯器中第 units 個位置（每字、每張圖片、每個換行算 1；零寬字元不算） */
export function rangeAtUnits(root: HTMLElement, units: number): Range {
  const range = document.createRange()
  let remaining = units
  const walk = (node: Node): boolean => {
    if (node instanceof Text) {
      for (let i = 0; i < node.data.length; i++) {
        if (node.data[i] === ZERO_WIDTH_SPACE) continue
        if (remaining === 0) {
          range.setStart(node, i)
          return true
        }
        remaining--
      }
      if (remaining === 0) {
        range.setStart(node, node.data.length)
        return true
      }
      return false
    }
    if (!(node instanceof HTMLElement)) return false
    if (node.dataset.assetId !== undefined || node.tagName === 'BR') {
      if (remaining === 0) {
        range.setStartBefore(node)
        return true
      }
      remaining--
      return false
    }
    return Array.from(node.childNodes).some(walk)
  }
  if (!Array.from(root.childNodes).some(walk)) {
    range.selectNodeContents(root)
    range.collapse(false)
  }
  range.collapse(true)
  return range
}
