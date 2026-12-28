import { NOTE_MARKER, isNoteText } from './noteMarker'
import { splitCodeBlocks } from '@zhuang1954dev/markdown'

/** 各行中的程式碼區塊：開頭記號行 → 最後一行與是否有結尾記號（沒有時延續到最後） */
export function codeLineSpans(lines: string[]): Map<number, { last: number; closed: boolean }> {
  const spans = new Map<number, { last: number; closed: boolean }>()
  let index = 0
  for (const { code, closed, text } of splitCodeBlocks(lines.join('\n'))) {
    const count = text.split('\n').length
    if (code) spans.set(index, { last: index + count - 1, closed })
    index += count
  }
  return spans
}

export interface CodeRange {
  /** 整個區塊（含記號行，不含最後一行的換行）[start, end) */
  start: number
  end: number
  /** 開頭與結尾記號行 [start, end)（沒有結尾時只有開頭） */
  fences: [number, number][]
}

/** 一行文字：body 為去掉備註記號的內容，bodyStart 為它在原文中的位置 */
interface TextLine {
  start: number
  end: number
  bodyStart: number
  body: string
}

interface TextPart {
  code: boolean
  closed: boolean
  lines: TextLine[]
}

/**
 * 把文字切成程式碼區塊與其他文字。行首的 `> ` 是備註記號，判斷記號時不算在內；
 * 備註行與一般行分開處理，程式碼區塊與公式都不會跨到另一種行
 */
export function textParts(text: string): TextPart[] {
  const runs: { note: boolean; lines: TextLine[] }[] = []
  let start = 0
  for (const line of text.split('\n')) {
    const note = isNoteText(line)
    const marker = note ? NOTE_MARKER.length : 0
    const end = start + line.length
    if (runs.at(-1)?.note !== note) runs.push({ note, lines: [] })
    runs[runs.length - 1].lines.push({ start, end, bodyStart: start + marker, body: line.slice(marker) })
    start = end + 1
  }
  return runs.flatMap(({ lines }) => {
    let from = 0
    return splitCodeBlocks(lines.map((line) => line.body).join('\n')).map(({ code, closed, text: part }) => {
      const to = from + part.split('\n').length
      const result = { code, closed, lines: lines.slice(from, to) }
      from = to
      return result
    })
  })
}

/** 文字中的程式碼區塊範圍；沒有結尾記號時，延續到內容最後或換成另一種行（備註行／一般行）為止 */
export function codeBlockRanges(text: string): CodeRange[] {
  return textParts(text).flatMap(({ code, closed, lines }) => {
    if (!code) return []
    const first = lines[0]
    const last = lines[lines.length - 1]
    return [{ start: first.start, end: last.end, fences: (closed ? [first, last] : [first]).map(({ start, end }): [number, number] => [start, end]) }]
  })
}

/** 以新文字取代 [start, end) 時，新文字是否在程式碼區塊裡 */
export function insertsIntoCode(text: string, start: number, end: number): boolean {
  return insideCode(`${text.slice(0, start)}x${text.slice(end)}`, start, start + 1)
}

/** [start, end) 是否都在同一個程式碼區塊裡 */
export function insideCode(text: string, start: number, end: number): boolean {
  return codeBlockRanges(text).some((code) => start >= code.start && end <= code.end)
}
