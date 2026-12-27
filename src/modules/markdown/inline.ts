import { findFormulas, maskFormulas, unescapeDollars } from './formula'
import type { FormulaRange } from './formula'
import type { Inline, MarkdownOptions, ParseInline } from './types'

const ESCAPABLE = new Set(['\\', '*', '~', '`', '[', ']', '(', ')', '>'])
const isSpace = (c: string | undefined) => c === undefined || /\s/.test(c)
const isEscape = (text: string, at: number) => text[at] === '\\' && ESCAPABLE.has(text[at + 1])

const PAIRS = [
  { marker: '**', type: 'bold' },
  { marker: '~~', type: 'strikethrough' },
  { marker: '*', type: 'italic' },
] as const

/** 找結尾記號（不跨行）：前一字不是空白；略過跳脫字元與行內程式碼 */
function findClose(text: string, from: number, limit: number, marker: string): number {
  for (let j = from; j < limit; j++) {
    const c = text[j]
    if (isEscape(text, j)) {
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

/** 從 `(` 開始的網址或路徑：`(網址)`，或含空白時的 `(<網址>)`；end 為 `)` 之後的位置 */
function findTarget(text: string, at: number, limit: number): { url: string; end: number } | null {
  if (text[at] !== '(') return null
  if (text[at + 1] === '<') {
    const close = text.indexOf('>)', at + 2)
    if (close > at + 2 && close < limit) return { url: text.slice(at + 2, close), end: close + 2 }
  }
  const close = text.indexOf(')', at + 1)
  if (close <= at + 1 || close >= limit) return null
  const url = text.slice(at + 1, close)
  return /\s/.test(url) ? null : { url, end: close + 1 }
}

/** at 位置的圖片 `![替代文字](路徑)`；不是圖片時為 null */
function findImage(text: string, at: number, limit: number): Extract<Inline, { type: 'image' }> | null {
  if (!text.startsWith('![', at)) return null
  const close = text.indexOf(']', at + 2)
  if (close < 0 || close >= limit) return null
  const target = findTarget(text, close + 1, limit)
  return target && { type: 'image', path: target.url, alt: text.slice(at + 2, close), start: at, end: target.end }
}

/** 找連結文字的 ]（略過跳脫字元與圖片） */
function findLabelEnd(text: string, from: number, limit: number): number {
  for (let j = from; j < limit; j++) {
    if (isEscape(text, j)) j++
    else if (text[j] === ']') return j
    else if (text[j] === '!') j = (findImage(text, j, limit)?.end ?? j + 1) - 1
  }
  return -1
}

interface Context {
  source: string
  /** 公式換成一般字元的原文（長度相同），用來找其他語法的記號 */
  text: string
  /** 開頭位置 → 公式 */
  formulas: Map<number, FormulaRange>
  options: MarkdownOptions
}

function parseRange(context: Context, from: number, to: number, inLink: boolean): Inline[] {
  const { source, text, formulas, options } = context
  /** 範圍內沒有公式 */
  const isPlain = (start: number, end: number) => formulas.size === 0 || text.slice(start, end) === source.slice(start, end)
  const result: Inline[] = []
  let textStart = from
  /** 把 textStart 到 end 的文字加入結果 */
  const flush = (end: number) => {
    if (end > textStart) result.push({ type: 'text', text: text.slice(textStart, end), start: textStart, end })
  }
  /** 加入 start 開始的片段，其後的文字從片段結尾開始 */
  const add = (node: Inline) => {
    flush(node.start)
    result.push(node)
    textStart = node.end
  }

  let i = from
  let limit = -1
  while (i < to) {
    // 換到下一行時才重新找行尾，單行很長時不重複搜尋
    if (i > limit) {
      const lineEnd = text.indexOf('\n', i)
      limit = lineEnd < 0 || lineEnd > to ? to : lineEnd
    }
    const formula = formulas.get(i)
    if (formula) {
      const { latex, display, start, end } = formula
      add({ type: 'formula', latex, display, start, end })
      i = end
      continue
    }
    const c = text[i]
    if (i + 1 < to && (isEscape(text, i) || (options.formula && c === '\\' && text[i + 1] === '$'))) {
      flush(i)
      textStart = i + 1
      i += 2
      continue
    }
    if (c === '`') {
      const end = text.indexOf('`', i + 1)
      if (end > i + 1 && end < limit && isPlain(i, end)) {
        add({ type: 'code', text: text.slice(i + 1, end), start: i, end: end + 1 })
        i = end + 1
        continue
      }
    }
    const pair = PAIRS.find(({ marker, type }) => text.startsWith(marker, i) && (type !== 'strikethrough' || options.strikethrough))
    if (pair) {
      const inner = i + pair.marker.length
      const close = isSpace(text[inner]) ? -1 : findClose(text, inner, limit, pair.marker)
      if (close > inner) {
        const end = close + pair.marker.length
        add({ type: pair.type, children: parseRange(context, inner, close, inLink), start: i, end })
        i = end
        continue
      }
    }
    if (c === '!') {
      const image = findImage(text, i, limit)
      if (image && isPlain(i, image.end)) {
        add(image)
        i = image.end
        continue
      }
    }
    if (c === '[' && !inLink) {
      const labelEnd = findLabelEnd(text, i + 1, limit)
      const target = labelEnd > i + 1 ? findTarget(text, labelEnd + 1, limit) : null
      if (target && isPlain(labelEnd, target.end)) {
        add({ type: 'link', url: target.url, children: parseRange(context, i + 1, labelEnd, true), start: i, end: target.end })
        i = target.end
        continue
      }
    }
    i++
  }
  flush(to)
  return result
}

/** 解析行內語法；\$ 已依選項處理過的內容使用 */
export function parseInlineContent(source: string, options: MarkdownOptions): Inline[] {
  const formulas = options.formula ? findFormulas(source) : []
  const text = maskFormulas(source, formulas)
  return parseRange({ source, text, formulas: new Map(formulas.map((formula) => [formula.start, formula])), options }, 0, source.length, false)
}

/** 啟用 escapedDollarAsFormula 時，先把 \$ 換成 $ */
export const prepareSource = (text: string, { formula, escapedDollarAsFormula }: MarkdownOptions): string =>
  formula && escapedDollarAsFormula ? unescapeDollars(text) : text

/**
 * 解析行內語法：**粗體**、*斜體*、`程式碼`、[文字](網址)、![替代文字](路徑)，擴充 ~~刪除線~~ 與公式。
 * 記號不跨行，開頭記號後與結尾記號前不能是空白，\ 跳脫記號字元；網址不檢查是否安全。
 * 公式優先於其他語法，例如 `$x$` 在行內程式碼的記號之間仍是公式
 */
export const parseInline: ParseInline = (text, options = {}) => {
  const source = prepareSource(text, options)
  return { source, inline: parseInlineContent(source, options) }
}
