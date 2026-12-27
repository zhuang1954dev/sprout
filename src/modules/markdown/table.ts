import { findFormulas, maskFormulas } from './formula'
import { parseInlineContent } from './inline'
import type { Inline, InlineContent, MarkdownOptions, Table, TableAlign } from './types'

/** 依 `|` 切成去掉前後空白的儲存格（`\|` 與公式中的 `|` 不切）；行首、行尾的 `|` 只是外框。沒有 `|` 時為 null */
function splitCells(line: string, options: MarkdownOptions): string[] | null {
  if (!line.includes('|')) return null
  const text = options.formula ? maskFormulas(line, findFormulas(line, options)) : line
  const cells: string[] = []
  let start = 0
  for (let i = 0; i < text.length; i++) {
    if (text[i] === '\\' && text[i + 1] === '|') i++
    else if (text[i] === '|') {
      cells.push(line.slice(start, i).trim())
      start = i + 1
    }
  }
  if (cells.length === 0) return null
  cells.push(line.slice(start).trim())
  if (cells[0] === '') cells.shift()
  if (cells.at(-1) === '') cells.pop()
  return cells
}

/** 分隔列（例如 `|:---|---:|`）的各欄對齊，沒有標示時靠左；不是分隔列時為 null */
function alignsOf(cells: string[] | null): TableAlign[] | null {
  if (!cells || cells.length === 0 || !cells.every((cell) => /^:?-+:?$/.test(cell))) return null
  return cells.map((cell) => (!cell.endsWith(':') ? 'left' : cell.startsWith(':') ? 'center' : 'right'))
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

const cellContent = (source: string, options: MarkdownOptions): InlineContent => ({
  source,
  inline: unescapeBars(parseInlineContent(source, options)),
})

/** 標題列與下一行的分隔列欄數相同時成為表格；不是表格時為 null */
export function openTable(header: string, delimiter: string, options: MarkdownOptions): Table | null {
  const aligns = alignsOf(splitCells(delimiter, options))
  const cells = aligns && splitCells(header, options)
  if (!cells || cells.length !== aligns.length) return null
  return { type: 'table', aligns, header: cells.map((cell) => cellContent(cell, options)), rows: [] }
}

/** 加入一列資料，儲存格比標題少時補空白；不是資料列（沒有 `|`）時為 false */
export function addRow(table: Table, line: string, options: MarkdownOptions): boolean {
  const cells = splitCells(line, options)
  if (!cells) return false
  while (cells.length < table.header.length) cells.push('')
  table.rows.push(cells.map((cell) => cellContent(cell, options)))
  return true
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
