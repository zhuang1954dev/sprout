import { codeLineSpans } from './codeBlock'
import type { Segment } from './model'
import { NOTE_MARKER, isNoteText } from './noteMarker'
import { formulaToText } from './plainTextFormula'

/** 某一行在一個捲動區中的上下緣（以內容最上方為 0） */
export interface Anchor {
  line: number
  top: number
  bottom: number
}

type Point = [from: number, to: number]

/** 依序排列的點之間以直線內插；超出頭尾時停在頭尾 */
function interpolate(points: Point[], x: number): number {
  if (points.length === 0) return 0
  const sorted = [...points].sort((a, b) => a[0] - b[0])
  const next = sorted.findIndex(([from]) => from > x)
  if (next === 0) return sorted[0][1]
  if (next === -1) return sorted[sorted.length - 1][1]
  const [x0, y0] = sorted[next - 1]
  const [x1, y1] = sorted[next]
  return y0 + ((y1 - y0) * (x - x0)) / (x1 - x0)
}

/** 第 line 行（可含小數）的高度位置 */
export const yAt = (anchors: Anchor[], line: number): number => interpolate(anchors.map((a) => [a.line, a.top]), line)

/** 高度 y 對應第幾行（可含小數） */
export const lineAt = (anchors: Anchor[], y: number): number => interpolate(anchors.map((a) => [a.top, a.line]), y)

/** 第 line 行的範圍；沒有畫出來的行（空行、記號行）以前後行內插 */
export function spanOf(anchors: Anchor[], line: number): { top: number; bottom: number } {
  const found = anchors.filter((a) => a.line === line)
  if (found.length > 0) return { top: Math.min(...found.map((a) => a.top)), bottom: Math.max(...found.map((a) => a.bottom)) }
  return { top: yAt(anchors, line), bottom: yAt(anchors, line + 1) }
}

/** 內容在編輯區中的各行；圖片以一個字代替 */
export function contentLines(content: Segment[]): string[] {
  return formulaToText(content)
    .map((segment) => (segment.type === 'text' ? segment.text : '\uFFFC'))
    .join('')
    .split('\n')
}

const newlines = (text: string) => text.split('\n').length - 1

/** 第 segment 個片段的第 offset 個字在 contentLines 的第幾行 */
export function lineOfSegment(content: Segment[], segment: number, offset: number): number {
  const before = contentLines(content.slice(0, segment)).length - 1
  const current = content[segment]
  return before + (current?.type === 'text' ? newlines(current.text.slice(0, offset)) : 0)
}

/** 節點文字與備註各自有文字的行號 */
export interface LineGroup {
  body: number[]
  note: number[]
}

/** 把 [from, to) 的行分成節點文字與備註（`> ` 開頭），略過空行 */
export function groupLines(lines: string[], from = 0, to = lines.length): LineGroup {
  const group: LineGroup = { body: [], note: [] }
  for (let i = from; i < to; i++) {
    const note = isNoteText(lines[i])
    const text = note ? lines[i].slice(NOTE_MARKER.length) : lines[i]
    if (text.trim() !== '') group[note ? 'note' : 'body'].push(i)
  }
  return group
}

const NODE_LINE = /^(?:#{1,6}|[ \t]*[-*+])(?=[ \t]|$)/

/** 整張 Markdown 中各節點佔的行 [start, end)：標題與清單項目各是一個節點，第一個有文字的行為根節點 */
export function documentNodeRanges(lines: string[]): [number, number][] {
  const code = codeLineSpans(lines)
  const first = lines.findIndex((line) => line.trim() !== '')
  const starts: number[] = []
  for (let i = 0; i < lines.length; i++) {
    if (i === first || NODE_LINE.test(lines[i])) starts.push(i)
    i = code.get(i)?.last ?? i
  }
  return starts.map((start, i) => [start, starts[i + 1] ?? lines.length])
}
