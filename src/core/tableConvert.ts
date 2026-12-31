import { markPairs } from './inlineMarks'
import { linksIn } from './inlineMarks'
import type { Segment } from './model'
import { isBlankLine, isNoteLine, joinLines, splitLines, unitLength } from './noteLines'
import { NOTE_MARKER } from './noteMarker'
import type { Line } from './noteLines'
import { formulaRanges, textToFormula } from './plainTextFormula'
import { contentBlocks } from './table'

/** 一行文字中代表圖片的字元 */
const IMAGE_CHAR = '￼'

type Cell = Line

/** 依空白切成儲存格；公式、連結與行內格式中的空白不切，公式以外的 `|` 改寫為 `\|` */
function cellsOf(line: Line): Cell[] {
  const images = line.filter((segment) => segment.type !== 'text')
  const text = line.map((segment) => (segment.type === 'text' ? segment.text : IMAGE_CHAR)).join('')
  const formulas = formulaRanges(text)
  const whole = [
    ...formulas,
    ...linksIn(text).map(({ start, end }): [number, number] => [start, end]),
    ...markPairs(text).map(({ open, close }): [number, number] => [open[0], close[1]]),
  ]
  /** 每個字是否在範圍內 */
  const covered = (ranges: [number, number][]) => {
    const flags = new Uint8Array(text.length)
    for (const [start, end] of ranges) flags.fill(1, start, end)
    return flags
  }
  const kept = covered(whole)
  const inFormula = covered(formulas)

  const cells: Cell[] = []
  let cell: Cell = []
  let buffer = ''
  const flushText = () => {
    if (buffer) cell.push({ type: 'text', text: buffer })
    buffer = ''
  }
  const flushCell = () => {
    flushText()
    if (cell.length > 0) cells.push(cell)
    cell = []
  }
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (c === IMAGE_CHAR && images.length > 0) {
      flushText()
      cell.push(images.shift()!)
    } else if (!kept[i] && /\s/.test(c)) flushCell()
    else if (c === '|' && !inFormula[i] && text[i - 1] !== '\\') buffer += '\\|'
    else buffer += c
  }
  flushCell()
  return cells
}

const text = (value: string): Segment => ({ type: 'text', text: value })

/** 去掉備註行開頭的 `> ` */
function withoutMarker(line: Line): Line {
  const [first, ...rest] = line
  return first?.type === 'text' ? [text(first.text.slice(NOTE_MARKER.length)), ...rest] : line
}

/**
 * 編輯器內容中把第 first 到 last 行轉為 Markdown 表格：每行一列、依空白切成儲存格，第一列為標題，空行略過；
 * 標題的欄數比其他列少時補空白欄。都是備註行時保留 `> `。
 * 同時有一般行與備註行、沒有文字、或已經是表格時回傳 null。caret 為表格最後一列行尾的位置（編輯器單位）
 */
export function convertToTable(content: Segment[], first: number, last: number): { content: Segment[]; caret: number } | null {
  const lines = splitLines(content)
  const selected = lines.slice(first, last + 1).filter((line) => !isBlankLine(line))
  const note = selected.length > 0 && selected.every(isNoteLine)
  if (!note && selected.some(isNoteLine)) return null
  const source = note ? selected.map(withoutMarker) : selected
  if (contentBlocks(textToFormula(joinLines(source))).some((block) => block.type === 'table')) return null
  const rows = source.map(cellsOf).filter((cells) => cells.length > 0)
  if (rows.length === 0) return null

  const columns = Math.max(...rows.map((cells) => cells.length))
  const prefix = note ? '> ' : ''
  const toLine = (cells: Cell[]): Line => [
    text(`${prefix}|`),
    ...Array.from({ length: columns }, (_, i): Segment[] => (cells[i] ? [text(' '), ...cells[i], text(' |')] : [text(' |')])).flat(),
  ]
  const [header, ...body] = rows
  const table = [toLine(header), [text(`${prefix}|${'---|'.repeat(columns)}`)], ...body.map(toLine)]
  const next = [...lines.slice(0, first), ...table, ...lines.slice(last + 1)]
  const caret = next.slice(0, first + table.length).reduce((sum, line) => sum + unitLength(line) + 1, 0) - 1
  return { content: joinLines(next), caret }
}
