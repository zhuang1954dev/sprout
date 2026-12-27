/** 開頭記號行：行首的 ` 或 ~（3 個以上）與語言名稱；` 的語言名稱中不能再有 `。不是開頭記號行時為 null */
export function openFence(line: string): { fence: string; language: string } | null {
  const match = /^(`{3,}|~{3,})(.*)$/.exec(line)
  if (!match || (match[1][0] === '`' && match[2].includes('`'))) return null
  return { fence: match[1], language: match[2].trim() }
}

/** 結尾記號行：同樣的記號、長度不短於開頭，後面只能有空白 */
export function closesFence(line: string, fence: string): boolean {
  const marker = line.trim()
  return marker.length >= fence.length && marker === fence[0].repeat(marker.length)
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
