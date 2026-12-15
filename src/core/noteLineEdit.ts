import type { AutoNumberResult } from './autoNumber'

function lineStartOf(text: string, pos: number): number {
  return text.lastIndexOf('\n', pos - 1) + 1
}

function lineEndOf(text: string, pos: number): number {
  const end = text.indexOf('\n', pos)
  return end === -1 ? text.length : end
}

/** 行首備註記號的長度：「> 」為 2、「>」為 1，不是備註行為 0 */
function markerLength(line: string): number {
  if (!line.startsWith('>')) return 0
  return line.startsWith('> ') ? 2 : 1
}

export interface NoteLineRange {
  /** 整行（不含換行） */
  line: [number, number]
  /** 行首的備註記號 */
  marker: [number, number]
}

/** 編輯器文字中每個備註行（以 > 開頭）的範圍 */
export function noteLineRanges(text: string): NoteLineRange[] {
  const result: NoteLineRange[] = []
  let start = 0
  for (const line of text.split('\n')) {
    const marker = markerLength(line)
    if (marker > 0) result.push({ line: [start, start + line.length], marker: [start, start + marker] })
    start += line.length + 1
  }
  return result
}

/**
 * 在 [start, end] 按「換行」時接續備註；不適用時回傳 null，由呼叫端做一般換行。
 * - 備註行換行（含只有記號的備註行）：下一行補上「> 」
 * - 游標在記號之前、選取範圍跨行：不適用
 */
export function noteNewLine(text: string, start: number, end: number): AutoNumberResult | null {
  const lineStart = lineStartOf(text, start)
  const lineEnd = lineEndOf(text, start)
  if (end > lineEnd) return null
  const marker = markerLength(text.slice(lineStart, lineEnd))
  if (marker === 0 || start < lineStart + marker) return null
  return { edits: [{ at: start, remove: end - start, insert: '\n> ' }], caret: start + 3 }
}

/** 游標在備註行的記號之後（畫面上的行首）按 Backspace：移除記號；不適用時回傳 null */
export function noteBackspace(text: string, start: number, end: number): AutoNumberResult | null {
  if (start !== end) return null
  const lineStart = lineStartOf(text, start)
  const marker = markerLength(text.slice(lineStart, lineEndOf(text, start)))
  if (marker === 0 || start === lineStart || start > lineStart + marker) return null
  return { edits: [{ at: lineStart, remove: marker, insert: '' }], caret: lineStart }
}

/**
 * 游標（沒有選取）落在備註行記號範圍內（記號之前、記號中間）時要移到的位置；不需移動時回傳 null。
 * - 一般情況移到記號之後（畫面上的行首）
 * - left 為按 ← 從行首往左移入：移到上一行行尾（第一行則留在記號之後）
 */
export function noteCaret(text: string, pos: number, left: boolean): number | null {
  const lineStart = lineStartOf(text, pos)
  const end = lineStart + markerLength(text.slice(lineStart, lineEndOf(text, pos)))
  if (pos >= end) return null
  return left && lineStart > 0 ? lineStart - 1 : end
}
