import { codeBlockRanges } from './codeBlock'
import { linksIn } from './inlineMarks'
import type { Canvas, Segment } from './model'
import type { NoteTarget } from './note'
import { setNote } from './note'
import { updateContent } from './operations'
import { relationsOf } from './relations'

/** 看起來是網址、但沒有開頭：網域（最後一段至少 2 個字母）、localhost 或 IP，後面可以接埠號與路徑 */
const BARE_URL = /^(?:localhost|(?:\d{1,3}\.){3}\d{1,3}|(?:[\p{L}\p{N}-]+\.)+\p{L}{2,})(?::\d+)?(?:[/?#]\S*)?$/iu

const isBareUrl = (target: string) => BARE_URL.test(target)

/** `[說明](google.com)` 的網址補上 `https://`；程式碼裡的不變，都不用補時回傳原內容 */
export function completeUrls(content: Segment[]): Segment[] {
  const codes = codeBlockRanges(content.map((segment) => (segment.type === 'text' ? segment.text : '\uFFFC')).join(''))
  let offset = 0
  let changed = false
  const next = content.map((segment) => {
    const from = offset
    offset += segment.type === 'text' ? segment.text.length : 1
    if (segment.type !== 'text') return segment
    const links = linksIn(segment.text, isBareUrl).filter(({ start }) => !codes.some((code) => from + start >= code.start && from + start < code.end))
    if (links.length === 0) return segment
    changed = true
    const text = links.reduceRight((value, { end, url }) => {
      const at = value.lastIndexOf(url, end)
      return `${value.slice(0, at)}https://${value.slice(at)}`
    }, segment.text)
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
