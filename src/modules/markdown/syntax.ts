import type { CodePart, Inline } from './types'

/** 開頭記號行：行首的 ` 或 ~（3 個以上）與語言名稱；` 的語言名稱中不能再有 `。不是開頭記號行時為 null */
export function openFence(line: string): { fence: string; language: string } | null {
  const match = /^(`{3,}|~{3,})(.*)$/.exec(line)
  if (!match || (match[1][0] === '`' && match[2].includes('`'))) return null
  return { fence: match[1], language: match[2].trim() }
}

/** 結尾記號行：同樣的記號、長度不短於開頭，後面只能有空白或 tab */
export function closesFence(line: string, fence: string): boolean {
  const marker = /^(`{3,}|~{3,})[ \t]*$/.exec(line)?.[1]
  return marker !== undefined && marker[0] === fence[0] && marker.length >= fence.length
}

/** 段落中的一行開頭會被當成其他區塊時，加上跳脫，例如 `# 不是標題` 寫成 `\# 不是標題` */
export function escapeLine(line: string): string {
  if (/^(#|>|[-*+](\s|$)|```|~~~)/.test(line)) return `\\${line}`
  return line.replace(/^(\d+)([.)])(?=\s|$)/, '$1\\$2')
}

/** escapeLine 的還原 */
export function unescapeLine(line: string): string {
  if (/^\\(#|>|[-*+](\s|$)|```|~~~)/.test(line)) return line.slice(1)
  return line.replace(/^(\d+)\\([.)])(?=\s|$)/, '$1$2')
}

/** 去掉行首最多 max 層的 `>`，回傳去掉幾層與剩下的文字 */
function stripQuotes(line: string, max: number): { depth: number; rest: string } {
  let rest = line.trimStart()
  let depth = 0
  while (depth < max && rest.startsWith('>')) {
    rest = rest.slice(1).trimStart()
    depth++
  }
  return { depth, rest }
}

/** 轉換程式碼區塊（含引用中的）以外的文字；記號行與區塊內容不變 */
export function mapOutsideCode(source: string, convert: (text: string) => string): string {
  const parts: string[] = []
  let outside: string[] = []
  let open: { fence: string; depth: number } | null = null
  const flush = () => {
    if (outside.length > 0) parts.push(convert(outside.join('\n')))
    outside = []
  }
  for (const line of source.split('\n')) {
    if (open) {
      const { depth, rest } = stripQuotes(line, open.depth)
      if (depth === open.depth) {
        if (closesFence(rest, open.fence)) open = null
        parts.push(line)
        continue
      }
      // 離開引用時，引用中的程式碼區塊結束
      open = null
    }
    const { depth, rest } = stripQuotes(line, Infinity)
    const fence = openFence(rest)?.fence
    if (fence) {
      flush()
      open = { fence, depth }
      parts.push(line)
    } else outside.push(line)
  }
  flush()
  return parts.join('\n')
}

/** 從 `(` 開始的網址或路徑：`(網址)`，或含空白時的 `(<網址>)`；end 為 `)` 之後的位置 */
export function findTarget(text: string, at: number, limit: number): { url: string; end: number } | null {
  if (text[at] !== '(') return null
  if (text[at + 1] === '<') {
    const close = text.indexOf('>)', at + 2)
    if (close > at + 2 && close < limit) return { url: text.slice(at + 2, close), end: close + 2 }
  }
  const close = text.indexOf(')', at + 1)
  if (close <= at + 1 || close >= limit) return null
  const url = text.slice(at + 1, close)
  return /\s/.test(url) ? null : { url, end: close + 1 }
}

/** at 位置的圖片 `![替代文字](路徑)`；不是圖片時為 null */
export function findImage(text: string, at: number, limit: number): Extract<Inline, { type: 'image' }> | null {
  if (!text.startsWith('![', at)) return null
  const close = text.indexOf(']', at + 2)
  if (close < 0 || close >= limit) return null
  const target = findTarget(text, close + 1, limit)
  return target && { type: 'image', path: target.url, alt: text.slice(at + 2, close), start: at, end: target.end }
}

/**
 * 把多行文字切成程式碼區塊與其他文字，各部分以換行接回就是原文。
 * 記號行的行首最多 3 個空白；沒有結尾記號時延續到最後
 */
export function splitCodeBlocks(source: string): CodePart[] {
  const parts: { code: boolean; closed: boolean; lines: string[] }[] = []
  const markerOf = (line: string) => /^ {0,3}([`~].*)$/.exec(line)?.[1] ?? ''
  let fence: string | null = null
  for (const line of source.split('\n')) {
    if (fence !== null) {
      const block = parts[parts.length - 1]
      block.lines.push(line)
      block.closed = closesFence(markerOf(line), fence)
      if (block.closed) fence = null
      continue
    }
    fence = openFence(markerOf(line))?.fence ?? null
    const last = parts.at(-1)
    if (fence === null && last && !last.code) last.lines.push(line)
    else parts.push({ code: fence !== null, closed: false, lines: [line] })
  }
  return parts.map(({ code, closed, lines }) => ({ code, closed, text: lines.join('\n') }))
}
