import { findFormulas, maskFormulas } from './formula'
import { parseInlineContent } from './inline'
import type { CellRange, Inline, InlineContent, MarkdownOptions, ParseInline, Table, TableAlign, TableRange } from './types'

/** 依 `|` 切成儲存格（`\|` 與公式中的 `|` 不切）；行首、行尾的 `|` 只是外框。沒有 `|` 時為 null */
function splitCells(line: string, options: MarkdownOptions): CellRange[] | null {
  if (!line.includes('|')) return null
  const text = options.formula ? maskFormulas(line, findFormulas(line, options)) : line
  const cells: CellRange[] = []
  let cellStart = 0
  const add = (cellEnd: number) => {
    const raw = line.slice(cellStart, cellEnd)
    const content = raw.trim()
    const start = content ? cellStart + raw.length - raw.trimStart().length : cellStart
    cells.push({ start, end: start + content.length, cellStart })
    cellStart = cellEnd + 1
  }
  for (let i = 0; i < text.length; i++) {
    if (text[i] === '\\' && text[i + 1] === '|') i++
    else if (text[i] === '|') add(i)
  }
  if (cells.length === 0) return null
  add(line.length)
  if (isEmpty(cells[0])) cells.shift()
  if (cells.length > 0 && isEmpty(cells[cells.length - 1])) cells.pop()
  return cells
}

const isEmpty = ({ start, end }: CellRange) => start === end

/** 分隔列（例如 `|:---|---:|`）的各欄對齊，沒有標示時靠左；不是分隔列時為 null */
function alignsOf(line: string, options: MarkdownOptions): TableAlign[] | null {
  const cells = splitCells(line, options)?.map(({ start, end }) => line.slice(start, end))
  if (!cells || cells.length === 0 || !cells.every((cell) => /^:?-+:?$/.test(cell))) return null
  return cells.map((cell) => (!cell.endsWith(':') ? 'left' : cell.startsWith(':') ? 'center' : 'right'))
}

/** 標題列與下一行的分隔列欄數相同時為表格的開頭；不是時為 null */
function matchHeader(header: string, delimiter: string, options: MarkdownOptions) {
  const aligns = alignsOf(delimiter, options)
  const cells = aligns && splitCells(header, options)
  return cells && cells.length === aligns.length ? { aligns, cells } : null
}

/** 資料列，儲存格比標題少時補空白；不是資料列（沒有 `|`）時為 null */
function matchRow(line: string, columns: number, options: MarkdownOptions): CellRange[] | null {
  const cells = splitCells(line, options)
  if (!cells) return null
  const at = line.length
  while (cells.length < columns) cells.push({ start: at, end: at, cellStart: at })
  return cells
}

/**
 * 找出文字中的表格與各儲存格的位置，供呼叫端對應回原文。
 * 不判斷程式碼區塊，先以 splitCodeBlocks 切開再使用
 */
export function findTables(text: string, options: MarkdownOptions = {}): TableRange[] {
  if (!text.includes('|')) return []
  let at = 0
  const lines = text.split('\n').map((line) => {
    const start = at
    at += line.length + 1
    return { line, start }
  })
  const move = (cells: CellRange[], by: number) =>
    cells.map(({ start, end, cellStart }) => ({ start: start + by, end: end + by, cellStart: cellStart + by }))
  const tables: TableRange[] = []
  for (let i = 0; i + 1 < lines.length; i++) {
    const matched = matchHeader(lines[i].line, lines[i + 1].line, options)
    if (!matched) continue
    const rows: CellRange[][] = []
    const { start } = lines[i]
    const header = move(matched.cells, start)
    for (i++; i + 1 < lines.length; i++) {
      const row = matchRow(lines[i + 1].line, header.length, options)
      if (!row) break
      rows.push(move(row, lines[i + 1].start))
    }
    tables.push({ start, end: lines[i].start + lines[i].line.length, aligns: matched.aligns, header, rows })
  }
  return tables
}

/** 儲存格中的 `\|` 顯示為 `|`（行內程式碼中也是） */
function unescapeBars(nodes: Inline[]): Inline[] {
  return nodes.flatMap((node): Inline[] => {
    if ('children' in node) return [{ ...node, children: unescapeBars(node.children) }]
    if (node.type === 'code') return [{ ...node, text: node.text.replaceAll('\\|', '|') }]
    if (node.type !== 'text') return [node]
    const parts: Inline[] = []
    let from = 0
    const add = (to: number) => {
      if (to > from) parts.push({ type: 'text', text: node.text.slice(from, to), start: node.start + from, end: node.start + to })
    }
    for (let at = node.text.indexOf('\\|'); at >= 0; at = node.text.indexOf('\\|', at + 2)) {
      add(at)
      from = at + 1
    }
    add(node.text.length)
    return parts
  })
}

/** 解析儲存格內容的行內語法，`\|` 顯示為 `|` */
export const parseTableCell: ParseInline = (source, options = {}) => ({
  source,
  inline: unescapeBars(parseInlineContent(source, options)),
})

const contentsOf = (line: string, cells: CellRange[], options: MarkdownOptions) =>
  cells.map(({ start, end }) => parseTableCell(line.slice(start, end), options))

/** 標題列與下一行的分隔列欄數相同時成為表格；不是表格時為 null */
export function openTable(header: string, delimiter: string, options: MarkdownOptions): Table | null {
  const matched = matchHeader(header, delimiter, options)
  return matched && { type: 'table', aligns: matched.aligns, header: contentsOf(header, matched.cells, options), rows: [] }
}

/** 加入一列資料；不是資料列時為 false */
export function addRow(table: Table, line: string, options: MarkdownOptions): boolean {
  const cells = matchRow(line, table.header.length, options)
  if (cells) table.rows.push(contentsOf(line, cells, options))
  return cells !== null
}

const DELIMITERS: Record<TableAlign, string> = { left: '---', center: ':---:', right: '---:' }

/** 一列寫成 `| 甲 | 乙 |`；cellText 轉換儲存格原文 */
export function tableLines({ aligns, header, rows }: Table, options: MarkdownOptions, cellText: (source: string) => string): string[] {
  const row = (cells: string[]) => `| ${cells.join(' | ')} |`
  const cellsOf = (contents: InlineContent[]) => row(contents.map(({ source }) => escapeBars(cellText(source), options)))
  return [cellsOf(header), row(aligns.map((align) => DELIMITERS[align])), ...rows.map(cellsOf)]
}

/** 儲存格中會被當成分隔的 `|` 改寫為 `\|` */
function escapeBars(source: string, options: MarkdownOptions): string {
  if (!source.includes('|')) return source
  const text = options.formula ? maskFormulas(source, findFormulas(source, options)) : source
  let result = ''
  for (let i = 0; i < source.length; i++) {
    if (text[i] === '\\' && text[i + 1] === '|') result += source[i++]
    else if (text[i] === '|') result += '\\'
    result += source[i]
  }
  return result
}
