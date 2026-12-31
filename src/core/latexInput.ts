import type { LatexCommand } from './latexCommands'

/** 對文字的一次修改：以 insert 取代 from～to，之後游標放在 caret（修改後的位置） */
export interface TextEdit {
  from: number
  to: number
  insert: string
  caret: number
}

/** 游標前正在輸入的指令，例如 `\fr`；start 為 `\` 的位置 */
export interface LatexQuery {
  start: number
  prefix: string
}

/** 插入後還在填的範本：位置都是目前文字中的位移 */
export interface TemplateFrame {
  start: number
  end: number
  slots: number[]
  /** 網址語法 `[]()` */
  link?: true
}

/** index 前面連續的 `\` 為奇數個時，index 的字元被跳脫（或接在指令開頭的 `\` 之後） */
export function isEscaped(text: string, index: number): boolean {
  let count = 0
  while (text[index - 1 - count] === '\\') count++
  return count % 2 === 1
}

/** 游標前是 `\` 加至少 1 個字母時回傳；`\\` 換行後接的字母不是指令 */
export function latexQueryAt(text: string, caret: number): LatexQuery | null {
  const match = /\\[A-Za-z]+$/.exec(text.slice(0, caret))
  if (!match || isEscaped(text, match.index)) return null
  return { start: match.index, prefix: match[0] }
}

/** 以指令的範本取代 from～to；有格時游標在第一格，並回傳要繼續填的範本 */
export function insertCommand(
  text: string,
  from: number,
  to: number,
  { template }: LatexCommand,
): { edit: TextEdit; frame: TemplateFrame | null } {
  // 不用參數的指令後面緊接字母時會變成另一個指令，例如 \alpha 接 x，以空白隔開
  const separator = /\\[A-Za-z]+$/.test(template.text) && /[A-Za-z]/.test(text[to] ?? '') ? ' ' : ''
  const slots = template.slots.map((slot) => from + slot)
  const end = from + template.text.length
  return {
    edit: { from, to, insert: template.text + separator, caret: slots[0] ?? end },
    frame: slots.length > 0 ? { start: from, end, slots } : null,
  }
}

/** 由修改前後的文字與修改後的游標，找出修改的範圍 */
export function editBetween(before: string, after: string, caret: number): TextEdit {
  const tail = after.slice(caret)
  let suffix = 0
  if (before.endsWith(tail)) suffix = tail.length
  else while (suffix < Math.min(before.length, after.length) && before.at(-1 - suffix) === after.at(-1 - suffix)) suffix++
  const limit = Math.min(before.length, after.length) - suffix
  let from = 0
  while (from < limit && before[from] === after[from]) from++
  return { from, to: before.length - suffix, insert: after.slice(from, after.length - suffix), caret }
}

/** 文字修改後更新範本的位置；修改範圍蓋到範本的邊界或格時，不再視為範本 */
export function shiftFrames(frames: TemplateFrame[], { from, to, insert }: TextEdit): TemplateFrame[] {
  const delta = insert.length - (to - from)
  const shift = (position: number) => (position >= to && position > from ? position + delta : position)
  return frames
    .filter((frame) => [frame.start, frame.end, ...frame.slots].every((p) => p <= from || p >= to))
    .map((frame) => ({
      ...frame,
      // 在範本之前插入時整個範本往後移
      start: frame.start >= to ? frame.start + delta : frame.start,
      end: shift(frame.end),
      slots: frame.slots.map(shift),
    }))
}

/** 游標離開後的範本不再使用（由外到內排列） */
export function framesAt(frames: TemplateFrame[], caret: number): TemplateFrame[] {
  return frames.filter((frame) => frame.start < caret && caret < frame.end)
}

/** 下一格的位置，最後一格之後為範本後面；游標不在範本內時為 null */
export function nextSlot(frames: TemplateFrame[], caret: number): number | null {
  const frame = framesAt(frames, caret).at(-1)
  if (!frame) return null
  return frame.slots.find((slot) => slot > caret) ?? frame.end
}
