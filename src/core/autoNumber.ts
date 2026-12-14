/** 從 at 起刪除 remove 個字，再插入 insert；位置以修改前的文字計算 */
export interface TextEdit {
  at: number
  remove: number
  insert: string
}

export interface AutoNumberResult {
  /** 依位置由前到後排列，彼此不重疊 */
  edits: TextEdit[]
  /** 修改後的游標位置 */
  caret: number
}

/** 沒有縮排、以「數字. 」開頭 */
const MARKER = /^(\d+)\. /

function lineStartOf(text: string, pos: number): number {
  return text.lastIndexOf('\n', pos - 1) + 1
}

function lineEndOf(text: string, pos: number): number {
  const end = text.indexOf('\n', pos)
  return end === -1 ? text.length : end
}

/**
 * 在 [start, end] 按「換行」時的自動編號；不適用時回傳 null，由呼叫端做一般換行。
 * - 「1. 蘋果」行尾換行：下一行補上「2. 」，緊接在後、沒有縮排的連續編號行接續重排
 * - 只有編號的行（例如「2. 」）換行：移除編號，游標留在這一行
 * - 有縮排的行、其他格式（「- 」「1)」）、游標在編號之前、選取範圍跨行：不適用
 */
export function autoNumberNewLine(text: string, start: number, end: number): AutoNumberResult | null {
  const lineStart = lineStartOf(text, start)
  const lineEnd = lineEndOf(text, start)
  if (end > lineEnd) return null
  const match = MARKER.exec(text.slice(lineStart, lineEnd))
  if (!match) return null
  const contentStart = lineStart + match[0].length
  if (start < contentStart) return null

  if (start === end && contentStart === lineEnd) {
    return { edits: [{ at: lineStart, remove: match[0].length, insert: '' }], caret: lineStart }
  }

  let next = Number(match[1]) + 1
  const marker = `${next}. `
  const edits: TextEdit[] = [{ at: start, remove: end - start, insert: `\n${marker}` }]
  let at = lineEnd + 1
  while (at <= text.length && lineEnd < text.length) {
    const following = MARKER.exec(text.slice(at, lineEndOf(text, at)))
    if (!following) break
    next += 1
    if (following[1] !== String(next)) edits.push({ at, remove: following[1].length, insert: String(next) })
    const nextBreak = text.indexOf('\n', at)
    if (nextBreak === -1) break
    at = nextBreak + 1
  }
  return { edits, caret: start + 1 + marker.length }
}

/** 套用 edits 後的文字 */
export function applyTextEdits(text: string, edits: TextEdit[]): string {
  let result = text
  for (const { at, remove, insert } of [...edits].reverse()) result = result.slice(0, at) + insert + result.slice(at + remove)
  return result
}
