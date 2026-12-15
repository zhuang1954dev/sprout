import { isColor } from './color'
import type { Segment } from './model'
import { FONT_SIZES } from './nodeStyle'

export type Mark = 'bold' | 'italic' | 'strike' | 'code'

/** 選取文字的文字樣式（`<span style>`）：只接受文字色與字體大小 */
export interface TextStyle {
  color?: string
  fontSize?: number
}

/** 顯示用的一段文字：start 為第一個字在原始文字中的位置，其後各字依序對應 */
export interface InlineLeaf {
  text: string
  start: number
  marks: Mark[]
  link?: string
  /** 所在 `<span style>` 的文字樣式（內層的優先）；沒有時省略 */
  style?: TextStyle
}

const ESCAPABLE = new Set(['\\', '*', '~', '`', '[', ']', '(', ')', '>'])
export const SAFE_LINK = /^(https?:\/\/|mailto:|canvas:)\S+$/
const isSpace = (c: string | undefined) => c === undefined || /\s/.test(c)

/** 找結尾記號（不跨行）：前一字不是空白；略過跳脫字元與行內程式碼 */
function findClose(text: string, from: number, limit: number, marker: string): number {
  for (let j = from; j < limit; j++) {
    const c = text[j]
    if (c === '\\' && ESCAPABLE.has(text[j + 1])) {
      j++
      continue
    }
    if (c === '`') {
      const end = text.indexOf('`', j + 1)
      if (end > j && end < limit) j = end
      continue
    }
    if (marker === '*' && c === '*' && text[j + 1] === '*' && j + 1 < limit) {
      j++
      continue
    }
    if (!text.startsWith(marker, j) || isSpace(text[j - 1]) || j === from) continue
    if (marker === '**' && text.startsWith('***', j)) return j + 1
    return j
  }
  return -1
}

/** 找連結文字的 ]（略過跳脫字元） */
function findLabelEnd(text: string, from: number, limit: number): number {
  for (let j = from; j < limit; j++) {
    if (text[j] === '\\' && ESCAPABLE.has(text[j + 1])) j++
    else if (text[j] === ']') return j
  }
  return -1
}

const SPAN_OPEN = '<span style="'
const SPAN_CLOSE = '</span>'

/** 解析 style 屬性：只保留合法的 color 與 font-size（12／14／16／20／24 px），後出現的優先 */
export function parseTextStyle(raw: string): TextStyle {
  const style: TextStyle = {}
  for (const item of raw.split(';')) {
    const colon = item.indexOf(':')
    if (colon < 0) continue
    const name = item.slice(0, colon).trim().toLowerCase()
    const value = item.slice(colon + 1).trim()
    if (name === 'color' && isColor(value)) style.color = value
    const size = /^(\d+)px$/i.exec(value)
    if (name === 'font-size' && size && FONT_SIZES.includes(Number(size[1]))) style.fontSize = Number(size[1])
  }
  return style
}

/** 文字樣式寫回標籤：`<span style="color:#e03131;font-size:16px">`；沒有任何項目時為空字串 */
export function textStyleTag(style: TextStyle): string {
  const items = [style.color !== undefined && `color:${style.color}`, style.fontSize !== undefined && `font-size:${style.fontSize}px`].filter(Boolean)
  return items.length > 0 ? `${SPAN_OPEN}${items.join(';')}">` : ''
}

/** 開始標籤的結尾（`">` 之後）：屬性內不能有 `"`、`<`、`>`；不是開始標籤時為 -1 */
function spanOpenEnd(text: string, from: number, limit: number): number {
  if (!text.startsWith(SPAN_OPEN, from)) return -1
  for (let j = from + SPAN_OPEN.length; j < limit; j++) {
    const c = text[j]
    if (c === '"') return text[j + 1] === '>' && j + 1 < limit ? j + 2 : -1
    if (c === '<' || c === '>') return -1
  }
  return -1
}

/** 找對應的結束標籤（不跨行，內層的開始標籤要先結束）；略過跳脫字元與行內程式碼 */
function findSpanClose(text: string, from: number, limit: number): number {
  let depth = 0
  for (let j = from; j < limit; j++) {
    const c = text[j]
    if (c === '\\' && ESCAPABLE.has(text[j + 1])) {
      j++
      continue
    }
    if (c === '`') {
      const end = text.indexOf('`', j + 1)
      if (end > j && end < limit) j = end
      continue
    }
    const openEnd = spanOpenEnd(text, j, limit)
    if (openEnd > 0) {
      depth++
      j = openEnd - 1
      continue
    }
    if (text.startsWith(SPAN_CLOSE, j) && j + SPAN_CLOSE.length <= limit) {
      if (depth === 0) return j
      depth--
      j += SPAN_CLOSE.length - 1
    }
  }
  return -1
}

/** 一組文字樣式標籤：開始標籤與結束標籤在原始文字中的範圍、style 屬性原文 */
export interface SpanPair {
  open: [number, number]
  close: [number, number]
  raw: string
}

/** 一組行內格式記號：開頭與結尾記號在原始文字中的範圍 */
export interface MarkPair {
  mark: Mark
  open: [number, number]
  close: [number, number]
}

interface Result {
  leaves: InlineLeaf[]
  markers: [number, number][]
  spans: SpanPair[]
  pairs: MarkPair[]
}

function parseRange(
  text: string,
  from: number,
  to: number,
  marks: Mark[],
  link: string | undefined,
  result: Result,
  style: TextStyle = {},
) {
  let buffer = ''
  let bufferStart = from
  const hasStyle = style.color !== undefined || style.fontSize !== undefined
  const extra = () => ({ ...(link ? { link } : {}), ...(hasStyle ? { style } : {}) })
  const flush = () => {
    if (buffer) result.leaves.push({ text: buffer, start: bufferStart, marks, ...extra() })
    buffer = ''
  }
  const literal = (c: string, raw: number) => {
    if (buffer && bufferStart + buffer.length !== raw) flush()
    if (!buffer) bufferStart = raw
    buffer += c
  }
  const marker = (start: number, end: number) => result.markers.push([start, end])

  let i = from
  while (i < to) {
    const lineEnd = text.indexOf('\n', i)
    const limit = lineEnd < 0 || lineEnd > to ? to : lineEnd
    const c = text[i]
    if (c === '\\' && i + 1 < to && ESCAPABLE.has(text[i + 1])) {
      marker(i, i + 1)
      literal(text[i + 1], i + 1)
      i += 2
      continue
    }
    if (c === '`') {
      const end = text.indexOf('`', i + 1)
      if (end > i + 1 && end < limit) {
        flush()
        marker(i, i + 1)
        marker(end, end + 1)
        result.pairs.push({ mark: 'code', open: [i, i + 1], close: [end, end + 1] })
        result.leaves.push({ text: text.slice(i + 1, end), start: i + 1, marks: [...marks, 'code'], ...extra() })
        i = end + 1
        continue
      }
    }
    const pair = (['**', '~~', '*'] as const).find((m) => text.startsWith(m, i))
    if (pair && !isSpace(text[i + pair.length])) {
      const end = findClose(text, i + pair.length, limit, pair)
      if (end > i + pair.length) {
        flush()
        marker(i, i + pair.length)
        marker(end, end + pair.length)
        const mark: Mark = pair === '**' ? 'bold' : pair === '~~' ? 'strike' : 'italic'
        result.pairs.push({ mark, open: [i, i + pair.length], close: [end, end + pair.length] })
        parseRange(text, i + pair.length, end, [...marks, mark], link, result, style)
        i = end + pair.length
        continue
      }
    }
    if (c === '[' && !link) {
      const labelEnd = findLabelEnd(text, i + 1, limit)
      const urlEnd = labelEnd > i && text[labelEnd + 1] === '(' ? text.indexOf(')', labelEnd + 2) : -1
      const url = urlEnd > 0 && urlEnd < limit ? text.slice(labelEnd + 2, urlEnd) : ''
      if (labelEnd > i + 1 && SAFE_LINK.test(url)) {
        flush()
        marker(i, i + 1)
        marker(labelEnd, urlEnd + 1)
        parseRange(text, i + 1, labelEnd, marks, url, result, style)
        i = urlEnd + 1
        continue
      }
    }
    if (c === '<') {
      const openEnd = spanOpenEnd(text, i, limit)
      const close = openEnd > 0 ? findSpanClose(text, openEnd, limit) : -1
      if (close >= 0) {
        flush()
        const raw = text.slice(i + SPAN_OPEN.length, openEnd - 2)
        marker(i, openEnd)
        marker(close, close + SPAN_CLOSE.length)
        result.spans.push({ open: [i, openEnd], close: [close, close + SPAN_CLOSE.length], raw })
        parseRange(text, openEnd, close, marks, link, result, { ...style, ...parseTextStyle(raw) })
        i = close + SPAN_CLOSE.length
        continue
      }
    }
    literal(c, i)
    i++
  }
  flush()
}

function parse(text: string): Result {
  const result: Result = { leaves: [], markers: [], spans: [], pairs: [] }
  parseRange(text, 0, text.length, [], undefined, result)
  return result
}

/**
 * 解析行內 Markdown：**粗體**、*斜體*、~~刪除線~~、`程式碼`、[文字](網址)、`<span style="…">文字</span>`；
 * 記號與標籤不跨行，網址只接受 http、https、mailto，\ 跳脫記號字元
 */
export function parseInline(text: string): InlineLeaf[] {
  return parse(text).leaves
}

/** 原始文字中記號字元的範圍（編輯時加淺色標示） */
export function inlineMarkers(text: string): [number, number][] {
  return parse(text).markers.sort((a, b) => a[0] - b[0])
}

/** 移除文字樣式標籤、保留文字（例如只顯示純文字的地方） */
export function stripTextStyles(text: string): string {
  const cuts = textStyleSpans(text)
    .flatMap(({ open, close }) => [open, close])
    .sort((a, b) => a[0] - b[0])
  let result = ''
  let from = 0
  for (const [a, b] of cuts) {
    result += text.slice(from, a)
    from = b
  }
  return result + text.slice(from)
}

/** 文字中的行內格式記號配對（粗體、斜體、刪除線、程式碼），外層在前 */
export function markPairs(text: string): MarkPair[] {
  return parse(text).pairs
}

/** 文字中的文字樣式標籤，外層在前 */
export function textStyleSpans(text: string): SpanPair[] {
  return parse(text).spans
}

/**
 * 清理文字樣式標籤（貼上、匯入、Markdown 套用時）：只保留合法的 color 與 font-size，
 * 沒有合法項目時移除開始與結束標籤、保留文字；沒有改變時回傳原文字
 */
export function sanitizeTextStyles(text: string): string {
  const edits: { range: [number, number]; text: string }[] = []
  for (const { open, close, raw } of parse(text).spans) {
    const tag = textStyleTag(parseTextStyle(raw))
    if (tag === text.slice(open[0], open[1])) continue
    edits.push({ range: open, text: tag }, ...(tag ? [] : [{ range: close, text: '' }]))
  }
  if (edits.length === 0) return text
  edits.sort((a, b) => b.range[0] - a.range[0])
  return edits.reduce((result, { range: [from, to], text: replacement }) => result.slice(0, from) + replacement + result.slice(to), text)
}

/** 清理內容中所有文字的文字樣式標籤；沒有改變時回傳原內容 */
export function sanitizeContentStyles(content: Segment[]): Segment[] {
  let changed = false
  const next = content.map((segment) => {
    if (segment.type !== 'text') return segment
    const text = sanitizeTextStyles(segment.text)
    if (text === segment.text) return segment
    changed = true
    return { ...segment, text }
  })
  return changed ? next : content
}

/** 顯示文字中的位置換算回原始文字的位置 */
export function rawOffset(leaves: InlineLeaf[], leafIndex: number, offset: number): number {
  const leaf = leaves[leafIndex]
  return leaf ? leaf.start + Math.min(offset, leaf.text.length) : 0
}
