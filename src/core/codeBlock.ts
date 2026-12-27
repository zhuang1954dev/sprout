import { splitCodeBlocks } from '../modules/markdown'

/** 程式碼區塊的開頭記號：``` 或 ~~~（3 個以上） */
export interface Fence {
  char: '`' | '~'
  length: number
}

/**
 * 開頭記號行（CommonMark）：行首最多 3 個空白，接著 3 個以上的 ` 或 ~，後面可以寫語言名稱；
 * ` 的語言名稱中不能再有 `。不是開頭記號行時為 null
 */
export function openFence(line: string): Fence | null {
  const match = /^ {0,3}(`{3,}|~{3,})(.*)$/.exec(line)
  if (!match) return null
  const char = match[1][0] as Fence['char']
  if (char === '`' && match[2].includes('`')) return null
  return { char, length: match[1].length }
}

/** 結尾記號行：行首最多 3 個空白，同樣的記號、長度不短於開頭，後面只能有空白 */
export function closesFence(line: string, fence: Fence): boolean {
  const match = /^ {0,3}(`{3,}|~{3,})[ \t]*$/.exec(line)
  return match !== null && match[1][0] === fence.char && match[1].length >= fence.length
}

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

/**
 * 文字中的程式碼區塊範圍。行首的 `>` 與其後一個空白是備註記號，判斷記號時不算在內；
 * 區塊只延續在同樣是備註行（或同樣不是）的行，換到另一種行或內容最後時結束（沒有結尾記號）
 */
export function codeBlockRanges(text: string): CodeRange[] {
  if (!/`{3}|~{3}/.test(text)) return []
  let at = 0
  const lines = text.split('\n').map((line) => {
    const start = at
    at += line.length + 1
    const note = line.startsWith('>')
    return { start, end: start + line.length, note, body: note ? line.slice(line.startsWith('> ') ? 2 : 1) : line }
  })
  const ranges: CodeRange[] = []
  for (let from = 0, to = 0; from < lines.length; from = to) {
    while (to < lines.length && lines[to].note === lines[from].note) to++
    for (const [open, { last, closed }] of codeLineSpans(lines.slice(from, to).map((line) => line.body))) {
      const first = lines[from + open]
      const final = lines[from + last]
      const fences: [number, number][] = [[first.start, first.end]]
      if (closed) fences.push([final.start, final.end])
      ranges.push({ start: first.start, end: final.end, fences })
    }
  }
  return ranges
}
