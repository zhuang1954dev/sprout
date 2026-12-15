import type { AutoNumberResult } from './autoNumber'
import type { TextStyle } from './inlineMarks'
import { parseInline, parseTextStyle, textStyleSpans, textStyleTag } from './inlineMarks'
import { noteBackspace, noteLineRanges } from './noteLineEdit'
import { formulaRanges } from './plainTextFormula'

/** 要修改的項目：有值為設定，值為 undefined 為移除（「預設」）；沒有列出的項目不變 */
export type TextStylePatch = { color?: string; fontSize?: number }

interface Char {
  ch: string
  /** 在原文字中的位置 */
  at: number
  style: TextStyle
  /** 不能放進標籤的字（換行、圖片、公式），前後的標籤分開 */
  breaker: boolean
}

const sameStyle = (a: TextStyle, b: TextStyle) => a.color === b.color && a.fontSize === b.fontSize
const isEmpty = (style: TextStyle) => style.color === undefined && style.fontSize === undefined

/** 拆成不含標籤的字，每個字帶著所在標籤合併後的樣式（內層的優先） */
function charsOf(text: string, breakers: (at: number) => boolean): Char[] {
  const styles: TextStyle[] = Array.from({ length: text.length }, () => ({}))
  const tag = new Array<boolean>(text.length).fill(false)
  for (const { open, close, raw } of textStyleSpans(text)) {
    for (let i = open[0]; i < open[1]; i++) tag[i] = true
    for (let i = close[0]; i < close[1]; i++) tag[i] = true
    const style = parseTextStyle(raw)
    for (let i = open[1]; i < close[0]; i++) styles[i] = { ...styles[i], ...style }
  }
  const chars: Char[] = []
  for (let i = 0; i < text.length; i++) if (!tag[i]) chars.push({ ch: text[i], at: i, style: styles[i], breaker: breakers(i) })
  return chars
}

/** 依每個字的樣式重新寫出標籤：樣式相同且相連的字放在同一個標籤，換行、圖片、公式不放進標籤 */
function render(chars: Char[]): { text: string; positions: number[] } {
  let text = ''
  const positions: number[] = []
  let open: TextStyle | null = null
  const close = () => {
    if (open) text += '</span>'
    open = null
  }
  for (const char of chars) {
    const style = char.breaker ? {} : char.style
    if (!open || !sameStyle(open, style)) {
      close()
      if (!isEmpty(style)) {
        text += textStyleTag(style)
        open = style
      }
    }
    positions.push(text.length)
    text += char.ch
  }
  close()
  return { text, positions }
}

/**
 * 把文字色、字體大小套用到 [start, end)（原文字位置）的字：標籤重新整理成一層，
 * 選取跨行時每行各自一個標籤，換行、圖片（objectChar）與公式不放進標籤；兩項都沒有的字不加標籤。
 * 回傳新文字與選取範圍在新文字中的位置（仍選取同樣的字）
 */
export function applyTextStyle(
  text: string,
  start: number,
  end: number,
  patch: TextStylePatch,
  objectChar: string,
): { text: string; start: number; end: number } {
  // 公式與備註行開頭的 > 記號不放進標籤（放進去就不再是公式或備註行）
  const fixed = [...formulaRanges(text), ...noteLineRanges(text).map(({ marker }) => marker)]
  const chars = charsOf(text, (at) => text[at] === '\n' || text[at] === objectChar || fixed.some(([a, b]) => at >= a && at < b))
  // 標籤放不進 `程式碼` 中間：碰到程式碼時，整段（含反引號）一起套用
  let [from0, to0] = [start, end]
  for (const leaf of parseInline(text)) {
    if (!leaf.marks.includes('code')) continue
    const [a, b] = [leaf.start - 1, leaf.start + leaf.text.length + 1]
    if (a < end && b > start) {
      from0 = Math.min(from0, a)
      to0 = Math.max(to0, b)
    }
  }
  for (const char of chars) {
    if (char.at < from0 || char.at >= to0 || char.breaker) continue
    const next: TextStyle = { ...char.style }
    for (const key of ['color', 'fontSize'] as const) {
      if (!(key in patch)) continue
      const value = patch[key]
      if (value === undefined) delete next[key]
      else (next as Record<string, unknown>)[key] = value
    }
    char.style = next
  }
  const { text: result, positions } = render(chars)
  const first = chars.findIndex((char) => char.at >= start)
  const last = chars.findLastIndex((char) => char.at < end)
  const from = first < 0 ? result.length : positions[first]
  const to = last < 0 ? from : positions[last] + 1
  return { text: result, start: from, end: Math.max(from, to) }
}

/** 移除沒有內容的文字樣式標籤（例如刪光了標籤內的字）；沒有時回傳原文字 */
export function removeEmptyTextStyles(text: string): string {
  let result = text
  for (;;) {
    const empty = textStyleSpans(result).filter(({ open, close }) => open[1] === close[0])
    if (empty.length === 0) return result
    for (const { open, close } of [...empty].reverse()) result = result.slice(0, open[0]) + result.slice(close[1])
  }
}

/**
 * 游標前緊接著文字樣式的開頭標籤時，退到第一個開頭標籤之前的位置；
 * 例：`> <span …>重點</span>` 游標在「重」前面，退到 `> ` 後面（備註行的 Backspace 照游標在記號後處理）
 */
export function beforeOpenTags(text: string, at: number): number {
  const opens = textStyleSpans(text).map(({ open }) => open)
  let position = at
  for (let tag = opens.find(([, b]) => b === position); tag; tag = opens.find(([, b]) => b === position)) position = tag[0]
  return position
}

const isLowSurrogate = (c: string | undefined) => c !== undefined && c >= '\udc00' && c <= '\udfff'

/**
 * 刪除時保留（編輯中隱藏的）文字樣式標籤，只刪看得到的字；瀏覽器自己刪會連標籤一起刪掉。
 * 沒有選取：Backspace 越過游標前的標籤刪前一個字，Delete 越過游標後的標籤刪後一個字；
 * 例：`甲<span …>重點</span>` 游標在「重」前面按 Backspace，刪掉「甲」。
 * 有選取（[start, end)）：刪掉範圍內標籤以外的字。
 * 刪除範圍和標籤沒有相鄰或重疊時回傳 null（照一般刪除）；沒有字可刪時不改變文字
 */
/** Backspace：備註行記號後（含越過開頭標籤）移除記號，否則刪除時保留文字樣式標籤 */
export function styledBackspace(text: string, start: number, end: number): AutoNumberResult | null {
  const caret = start === end ? beforeOpenTags(text, start) : start
  return noteBackspace(text, caret, start === end ? caret : end) ?? deleteKeepingTags(text, start, end, true)
}

export function deleteKeepingTags(text: string, start: number, end: number, backward: boolean): AutoNumberResult | null {
  const tags = textStyleSpans(text).flatMap(({ open, close }) => [open, close])
  if (tags.length === 0) return null
  const touches = (from: number, to: number) => tags.some(([a, b]) => a <= to && b >= from)
  if (start !== end) {
    if (!touches(start, end)) return null
    const edits: AutoNumberResult['edits'] = []
    let from = start
    for (const [a, b] of [...tags].sort((x, y) => x[0] - y[0])) {
      if (b <= from || a >= end) continue
      if (a > from) edits.push({ at: from, remove: a - from, insert: '' })
      from = Math.max(from, b)
    }
    if (from < end) edits.push({ at: from, remove: end - from, insert: '' })
    return { edits, caret: start }
  }
  const edge = (at: number) => tags.find(([a, b]) => (backward ? b === at : a === at))
  let at = start
  for (let tag = edge(at); tag; tag = edge(at)) at = backward ? tag[0] : tag[1]
  if (backward ? at === 0 : at >= text.length) return at === start ? null : { edits: [], caret: start }
  const size = backward ? (isLowSurrogate(text[at - 1]) ? 2 : 1) : isLowSurrogate(text[at + 1]) ? 2 : 1
  const [from, to] = backward ? [at - size, at] : [at, at + size]
  if (at === start && !touches(from, to)) return null
  return { edits: [{ at: from, remove: size, insert: '' }], caret: backward ? start - size : start }
}
