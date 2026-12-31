import { codeBlockRanges } from './codeBlock'
import { SAFE_LINK, markPairs } from './inlineMarks'
import { formatLink } from './linkSyntax'
import type { Canvas, Segment } from './model'
import type { NoteTarget } from './note'
import { setNote } from './note'
import { updateContent } from './operations'
import { relationsOf } from './relations'

/** 看起來是網址、但沒有開頭：網域（最後一段至少 2 個字母）、localhost 或 IP，後面可以接埠號與路徑 */
const BARE_URL = /^(?:localhost|(?:\d{1,3}\.){3}\d{1,3}|(?:[\p{L}\p{N}-]+\.)+\p{L}{2,})(?::\d+)?(?:[/?#]\S*)?$/iu

const ACCEPTED_SCHEME = /^(?:https?:\/\/|mailto:)/i

/** 連結開頭的 `[顯示文字](`；跳脫的字先略過，此時沒有顯示文字 */
const LINK_START = /\\[^\n]|\[((?:\\.|[^\]\\\n])*)\]\(/g

/** 補上網址的開頭，空白與括號改成編碼；不是可以開啟的網址時為 null */
function completeUrl(target: string): string | null {
  const url = target.trim()
  // 後面有標題的寫法，例如 `https://a.com "標題"`
  if (/\s"/.test(url)) return null
  const encoded = url.replace(/\s+/g, '%20').replaceAll('(', '%28').replaceAll(')', '%29')
  const hasScheme = ACCEPTED_SCHEME.test(encoded)
  if (!hasScheme && !BARE_URL.test(encoded)) return null
  const full = hasScheme ? encoded.replace(ACCEPTED_SCHEME, (scheme) => scheme.toLowerCase()) : `https://${encoded}`
  return SAFE_LINK.test(full) ? full : null
}

/** 從 from 開始的網址結尾 `)` 的位置，沒有時為 -1：成對的括號屬於網址；沒有成對，或因此才包含空白時，到第一個 `)` 為止 */
function targetEnd(text: string, from: number): number {
  const line = text.slice(from).split('\n', 1)[0]
  const first = line.indexOf(')')
  if (first < 0) return -1
  let depth = 1
  let paired = first
  for (const { 0: char, index } of line.matchAll(/[()]/g)) {
    depth += char === '(' ? 1 : -1
    if (depth > 0) continue
    paired = index
    break
  }
  const hasSpace = (end: number) => /\s/.test(line.slice(0, end))
  return from + (hasSpace(paired) && !hasSpace(first) ? first : paired)
}

/** 文字中的連結都補完整；skip 判斷從該位置開始的連結是否不處理 */
function completeText(text: string, skip: (at: number) => boolean): string {
  let result = ''
  let last = 0
  for (const { 0: source, 1: label, index } of text.matchAll(LINK_START)) {
    if (label === undefined || index < last || skip(index)) continue
    const from = index + source.length
    const end = targetEnd(text, from)
    const url = end < 0 ? null : completeUrl(text.slice(from, end))
    if (url === null) continue
    result += text.slice(last, index) + (label.trim() ? `[${label}](${url})` : formatLink(url, url))
    last = end + 1
  }
  return result + text.slice(last)
}

/**
 * 連結的網址補完整：`[說明](google.com)` 補上 `https://`，空白與括號改成編碼，沒有顯示文字時以網址為顯示文字；
 * 程式碼裡的不變，都不用補時回傳原內容
 */
export function completeUrls(content: Segment[]): Segment[] {
  const blocks = codeBlockRanges(content.map((segment) => (segment.type === 'text' ? segment.text : '\uFFFC')).join(''))
  let offset = 0
  let changed = false
  const next = content.map((segment) => {
    const from = offset
    offset += segment.type === 'text' ? segment.text.length : 1
    if (segment.type !== 'text' || !segment.text.includes('](')) return segment
    const codes = markPairs(segment.text).filter(({ mark }) => mark === 'code')
    const text = completeText(
      segment.text,
      (at) => blocks.some(({ start, end }) => from + at >= start && from + at < end) || codes.some(({ open, close }) => at >= open[0] && at < close[1]),
    )
    if (text === segment.text) return segment
    changed = true
    return { ...segment, text }
  })
  return changed ? next : content
}

/** 節點的內容與備註、關聯線的備註補上網址的開頭；沒有改變時回傳原畫布 */
export function completeItemUrls(canvas: Canvas, target: NoteTarget, now: number = Date.now()): Canvas {
  const item = target.kind === 'node' ? canvas.nodes[target.id] : relationsOf(canvas)[target.id]
  if (!item) return canvas
  const next = 'content' in item ? updateContent(canvas, target.id, completeUrls(item.content), now) : canvas
  return item.note ? setNote(next, target, completeUrls(item.note), now) : next
}

/** after 中和 before 不同的節點都補上網址的開頭 */
export function completeChangedUrls(before: Canvas, after: Canvas, now: number = Date.now()): Canvas {
  return Object.values(after.nodes)
    .filter((node) => node !== before.nodes[node.id])
    .reduce((canvas, { id }) => completeItemUrls(canvas, { kind: 'node', id }, now), after)
}
