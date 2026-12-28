import type { AutoNumberResult } from './autoNumber'

function lineStartOf(text: string, pos: number): number {
  return pos === 0 ? 0 : text.lastIndexOf('\n', pos - 1) + 1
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

/** 在有文字的一行行尾按 Delete、下一行是備註行：移除換行與記號；不適用時回傳 null */
export function noteDelete(text: string, start: number, end: number): AutoNumberResult | null {
  if (start !== end || text[start] !== '\n' || start === lineStartOf(text, start)) return null
  const marker = markerLength(text.slice(start + 1, lineEndOf(text, start + 1)))
  if (marker === 0) return null
  return { edits: [{ at: start, remove: 1 + marker, insert: '' }], caret: start }
}

/** 游標在備註記號之前或之中時，應移到的位置（記號之後）；不需要移動時回傳 null */
export function caretAfterMarker(text: string, pos: number): number | null {
  const lineStart = lineStartOf(text, pos)
  const textStart = lineStart + markerLength(text.slice(lineStart, lineEndOf(text, pos)))
  return pos < textStart ? textStart : null
}

/** 游標在備註記號之後往左移時的位置：上一行行尾，沒有上一行時不動；不在記號之後時回傳 null */
export function caretBeforeNote(text: string, pos: number): number | null {
  const lineStart = lineStartOf(text, pos)
  const marker = markerLength(text.slice(lineStart, lineEndOf(text, pos)))
  if (marker === 0 || pos !== lineStart + marker) return null
  return lineStart === 0 ? pos : lineStart - 1
}
