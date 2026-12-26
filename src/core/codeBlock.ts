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
  const ranges: CodeRange[] = []
  let open: { fence: Fence; note: boolean; range: CodeRange } | null = null
  let lineStart = 0
  let lastEnd = 0
  for (const line of text.split('\n')) {
    const lineEnd = lineStart + line.length
    const note = line.startsWith('>')
    const body = note ? line.slice(line.startsWith('> ') ? 2 : 1) : line
    if (open && open.note !== note) {
      open.range.end = lastEnd
      ranges.push(open.range)
      open = null
    }
    if (open) {
      if (closesFence(body, open.fence)) {
        open.range.fences.push([lineStart, lineEnd])
        open.range.end = lineEnd
        ranges.push(open.range)
        open = null
      }
    } else {
      const fence = openFence(body)
      if (fence) open = { fence, note, range: { start: lineStart, end: lineEnd, fences: [[lineStart, lineEnd]] } }
    }
    lastEnd = lineEnd
    lineStart = lineEnd + 1
  }
  if (open) {
    open.range.end = lastEnd
    ranges.push(open.range)
  }
  return ranges
}
