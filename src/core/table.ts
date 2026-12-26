import { closesFence, openFence } from './codeBlock'
import { parseInline } from './inlineMarks'
import type { InlineLeaf } from './inlineMarks'
import type { Segment, TextAlign } from './model'

/** 內容中的位置：第 segment 個片段的第 offset 個字；公式、圖片的 offset 0 為前、1 為後 */
export interface TablePos {
  segment: number
  offset: number
}

/** 內容的一小段：index 為原本的片段，offset 為在該片段文字中的起點 */
export interface ContentPiece {
  segment: Segment
  index: number
  offset: number
}

export interface TableCell {
  /** 去掉前後空白的內容 */
  pieces: ContentPiece[]
  /** 儲存格開頭在原始內容中的位置（空白的儲存格用來放游標） */
  start: TablePos
}

export interface TableRow {
  /** 數量等於標題的欄數 */
  cells: TableCell[]
  /** 比標題多出、不顯示的儲存格 */
  extra: TableCell[]
}

export interface TableBlock {
  type: 'table'
  aligns: TextAlign[]
  header: TableRow
  rows: TableRow[]
}

/** 程式碼區塊：記號行之間的內容（不含記號行），原樣顯示 */
export interface CodeBlock {
  type: 'code'
  pieces: ContentPiece[]
}

export type ContentBlock = { type: 'inline'; pieces: ContentPiece[] } | TableBlock | CodeBlock

interface Line {
  from: TablePos
  to: TablePos
}

const lengthOf = (segment: Segment) => (segment.type === 'text' ? segment.text.length : 1)

function slice(content: Segment[], from: TablePos, to: TablePos): ContentPiece[] {
  const pieces: ContentPiece[] = []
  for (let index = from.segment; index <= to.segment; index++) {
    const segment = content[index]
    const start = index === from.segment ? from.offset : 0
    const end = index === to.segment ? to.offset : lengthOf(segment)
    if (end <= start) continue
    pieces.push({ segment: segment.type === 'text' ? { type: 'text', text: segment.text.slice(start, end) } : segment, index, offset: start })
  }
  return pieces
}

function linesOf(content: Segment[]): Line[] {
  const lines: Line[] = []
  let from: TablePos = { segment: 0, offset: 0 }
  content.forEach((segment, index) => {
    if (segment.type !== 'text') return
    for (let at = segment.text.indexOf('\n'); at >= 0; at = segment.text.indexOf('\n', at + 1)) {
      lines.push({ from, to: { segment: index, offset: at } })
      from = { segment: index, offset: at + 1 }
    }
  })
  const last = content.length - 1
  lines.push({ from, to: { segment: last, offset: lengthOf(content[last]) } })
  return lines
}

/** 去掉前後空白；公式與圖片不受影響 */
function trimPieces(pieces: ContentPiece[]): ContentPiece[] {
  const result = [...pieces]
  while (result[0]?.segment.type === 'text') {
    const { segment, index, offset } = result[0]
    const text = segment.text.trimStart()
    if (text) {
      result[0] = { segment: { type: 'text', text }, index, offset: offset + segment.text.length - text.length }
      break
    }
    result.shift()
  }
  for (let last = result.at(-1); last?.segment.type === 'text'; last = result.at(-1)) {
    const text = last.segment.text.trimEnd()
    result.pop()
    if (text) {
      result.push({ ...last, segment: { type: 'text', text } })
      break
    }
  }
  return result
}

/** 依 `|` 切成儲存格（`\|` 不切）；行首、行尾的 `|` 只是外框。沒有 `|` 時為 null */
function cellsOf(content: Segment[], line: Line): TableCell[] | null {
  const bars: TablePos[] = []
  for (const { segment, index, offset } of slice(content, line.from, line.to)) {
    if (segment.type !== 'text') continue
    for (let i = 0; i < segment.text.length; i++) {
      if (segment.text[i] === '\\' && segment.text[i + 1] === '|') i++
      else if (segment.text[i] === '|') bars.push({ segment: index, offset: offset + i })
    }
  }
  if (bars.length === 0) return null
  const starts = [line.from, ...bars.map(({ segment, offset }) => ({ segment, offset: offset + 1 }))]
  const cells = starts.map((start, i) => ({ start, pieces: trimPieces(slice(content, start, bars[i] ?? line.to)) }))
  if (cells[0].pieces.length === 0) cells.shift()
  if (cells.at(-1)?.pieces.length === 0) cells.pop()
  return cells
}

/** 分隔列（例如 `|:---|---:|`）的各欄對齊，沒有標示時靠左；不是分隔列時為 null */
function alignsOf(cells: TableCell[] | null): TextAlign[] | null {
  if (!cells || cells.length === 0) return null
  const aligns: TextAlign[] = []
  for (const { pieces } of cells) {
    const [piece] = pieces
    if (pieces.length !== 1 || piece.segment.type !== 'text' || !/^:?-+:?$/.test(piece.segment.text)) return null
    const { text } = piece.segment
    aligns.push(!text.endsWith(':') ? 'left' : text.startsWith(':') ? 'center' : 'right')
  }
  return aligns
}

/** 補齊或拆出多的儲存格，讓欄數等於標題 */
function fitRow(cells: TableCell[], columns: number, end: TablePos): TableRow {
  const missing = Array.from({ length: Math.max(0, columns - cells.length) }, (): TableCell => ({ pieces: [], start: end }))
  return { cells: [...cells.slice(0, columns), ...missing], extra: cells.slice(columns) }
}

/** 每一行的文字（公式、圖片以一個字代替，不會被當成記號） */
function lineTexts(content: Segment[], lines: Line[]): string[] {
  return lines.map((line) =>
    slice(content, line.from, line.to)
      .map(({ segment }) => (segment.type === 'text' ? segment.text : '\uFFFC'))
      .join(''),
  )
}

/** 程式碼區塊：開頭記號行 → 結尾記號行（沒有結尾時為 -1，延續到最後一行） */
function codeSpans(texts: string[]): Map<number, number> {
  const spans = new Map<number, number>()
  for (let i = 0; i < texts.length; i++) {
    const fence = openFence(texts[i])
    if (!fence) continue
    let close = i + 1
    while (close < texts.length && !closesFence(texts[close], fence)) close++
    spans.set(i, close < texts.length ? close : -1)
    if (close >= texts.length) break
    i = close
  }
  return spans
}

/**
 * 把內容分成一般內容、程式碼區塊與 Markdown 表格。
 * 程式碼區塊（CommonMark）：``` 或 ~~~ 開頭的行到同樣記號、長度不短於開頭的行，沒有結尾時延續到內容最後；區塊內不再解析表格。
 * 表格：標題列的下一行是欄數相同的分隔列時成為表格，其後有 `|` 的行都是資料列，遇到沒有 `|` 的行結束。
 * 一般內容保留與表格相鄰的換行；程式碼區塊獨佔幾行，緊接在後面的換行不再多出空行。
 */
export function contentBlocks(content: Segment[]): ContentBlock[] {
  if (content.length === 0) return []
  const inline = (from: TablePos, to: TablePos): ContentBlock => ({ type: 'inline', pieces: slice(content, from, to) })
  const start: TablePos = { segment: 0, offset: 0 }
  const end: TablePos = { segment: content.length - 1, offset: lengthOf(content[content.length - 1]) }
  const lines = linesOf(content)
  const texts = lineTexts(content, lines)
  const codes = codeSpans(texts)
  if (codes.size === 0 && !texts.some((text) => text.includes('|'))) return [inline(start, end)]

  const inCode = new Set<number>()
  for (const [open, close] of codes) for (let i = open; i <= (close < 0 ? lines.length - 1 : close); i++) inCode.add(i)
  const rows = lines.map((line, i) => (inCode.has(i) ? null : cellsOf(content, line)))
  const blocks: ContentBlock[] = []
  let from = start
  for (let i = 0; i < lines.length; i++) {
    const close = codes.get(i)
    if (close !== undefined) {
      const before = inline(from, lines[i].from)
      if (before.type === 'inline' && before.pieces.length > 0) blocks.push(before)
      const last = close < 0 ? lines.length - 1 : close
      const inner = i + 1 < lines.length ? lines[i + 1].from : lines[i].to
      blocks.push({ type: 'code', pieces: close < 0 ? slice(content, inner, end) : close > i + 1 ? slice(content, inner, lines[close - 1].to) : [] })
      from = last + 1 < lines.length ? lines[last + 1].from : end
      i = last
      continue
    }
    if (i + 1 >= lines.length) break
    const header = rows[i]
    const aligns = header && alignsOf(rows[i + 1])
    if (!header || !aligns || aligns.length !== header.length) continue
    let next = i + 2
    while (next < lines.length && rows[next]) next++
    if (i > 0) blocks.push(inline(from, lines[i].from))
    blocks.push({
      type: 'table',
      aligns,
      header: fitRow(header, aligns.length, lines[i].to),
      rows: lines.slice(i + 2, next).map((line, n) => fitRow(rows[i + 2 + n]!, aligns.length, line.to)),
    })
    from = lines[next - 1].to
    i = next - 1
  }
  const rest = inline(from, end)
  if (rest.type === 'inline' && rest.pieces.length > 0) blocks.push(rest)
  return blocks
}

/** 儲存格文字的行內格式：`\|` 顯示為 `|`（行內程式碼中也是） */
export function parseCellInline(text: string): InlineLeaf[] {
  return parseInline(text).flatMap((leaf) => {
    const leaves: InlineLeaf[] = []
    let from = 0
    for (let at = leaf.text.indexOf('\\|'); at >= 0; at = leaf.text.indexOf('\\|', at + 2)) {
      if (at > from) leaves.push({ ...leaf, text: leaf.text.slice(from, at), start: leaf.start + from })
      from = at + 1
    }
    leaves.push({ ...leaf, text: leaf.text.slice(from), start: leaf.start + from })
    return leaves
  })
}
