import { findTables, parseTableCell, splitCodeBlocks } from '@zhuang1954dev/markdown'
import type { CellRange } from '@zhuang1954dev/markdown'
import { INLINE_OPTIONS, toLeaves } from './inlineMarks'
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

const lengthOf = (segment: Segment) => (segment.type === 'text' ? segment.text.length : 1)

/**
 * 把內容分成一般內容、程式碼區塊與 Markdown 表格，語法由 Markdown 模組判斷；公式、圖片以一個字代替，不會被當成記號。
 * 一般內容保留與表格相鄰的換行；程式碼區塊獨佔幾行，緊接在後面的換行不再多出空行。
 */
export function contentBlocks(content: Segment[]): ContentBlock[] {
  const text = content.map((segment) => (segment.type === 'text' ? segment.text : '\uFFFC')).join('')
  let total = 0
  /** 每個片段在 text 中的起點 */
  const bases = content.map((segment) => {
    const base = total
    total += lengthOf(segment)
    return base
  })
  const slice = (from: number, to: number): ContentPiece[] =>
    content.flatMap((segment, index): ContentPiece[] => {
      const start = Math.max(0, from - bases[index])
      const end = Math.min(lengthOf(segment), to - bases[index])
      if (end <= start) return []
      return [{ segment: segment.type === 'text' ? { type: 'text', text: segment.text.slice(start, end) } : segment, index, offset: start }]
    })
  /** 位置剛好在兩個片段之間時，算在前一個片段 */
  const posOf = (at: number): TablePos => {
    const segment = Math.max(0, bases.findLastIndex((base) => base < at))
    return { segment, offset: at - bases[segment] }
  }

  const blocks: ContentBlock[] = []
  let from = 0
  const addInline = (to: number) => {
    const pieces = slice(from, to)
    if (pieces.length > 0) blocks.push({ type: 'inline', pieces })
  }
  let partStart = 0
  for (const { code, closed, text: part } of splitCodeBlocks(text)) {
    const partEnd = partStart + part.length
    if (code) {
      addInline(partStart)
      const innerEnd = closed ? partStart + part.lastIndexOf('\n') : partEnd
      const firstBreak = part.indexOf('\n')
      blocks.push({ type: 'code', pieces: firstBreak < 0 ? [] : slice(partStart + firstBreak + 1, innerEnd) })
      from = partEnd + 1
    } else {
      const cellsOf = (cells: CellRange[]) =>
        cells.map(({ start, end, cellStart }): TableCell => ({
          pieces: slice(partStart + start, partStart + end),
          start: posOf(partStart + cellStart),
        }))
      for (const { start, end, aligns, header, rows } of findTables(part)) {
        const toRow = (cells: CellRange[]): TableRow => ({
          cells: cellsOf(cells.slice(0, aligns.length)),
          extra: cellsOf(cells.slice(aligns.length)),
        })
        addInline(partStart + start)
        blocks.push({ type: 'table', aligns, header: toRow(header), rows: rows.map(toRow) })
        from = partStart + end
      }
    }
    partStart = partEnd + 1
  }
  addInline(total)
  return blocks
}

/** 儲存格文字的行內格式：`\|` 顯示為 `|`（行內程式碼中也是） */
export function parseCellInline(text: string): InlineLeaf[] {
  return toLeaves(parseTableCell(text, INLINE_OPTIONS))
}
