export type Mark = 'bold' | 'italic' | 'strike' | 'code'

/** 顯示用的一段文字：start 為第一個字在原始文字中的位置，其後各字依序對應 */
export interface InlineLeaf {
  text: string
  start: number
  marks: Mark[]
  link?: string
}

const ESCAPABLE = new Set(['\\', '*', '~', '`', '[', ']', '(', ')', '>'])
export const SAFE_LINK = /^(https?:\/\/|mailto:|canvas:)\S+$/
const isSpace = (c: string | undefined) => c === undefined || /\s/.test(c)

/** 找結尾記號（不跨行）：前一字不是空白；略過跳脫字元與行內程式碼 */
function findClose(text: string, from: number, limit: number, marker: string): number {
  for (let j = from; j < limit; j++) {
    const c = text[j]
    if (c === '\\' && ESCAPABLE.has(text[j + 1])) {
      j++
      continue
    }
    if (c === '`') {
      const end = text.indexOf('`', j + 1)
      if (end > j && end < limit) j = end
      continue
    }
    if (marker === '*' && c === '*' && text[j + 1] === '*' && j + 1 < limit) {
      j++
      continue
    }
    if (!text.startsWith(marker, j) || isSpace(text[j - 1]) || j === from) continue
    if (marker === '**' && text.startsWith('***', j)) return j + 1
    return j
  }
  return -1
}

/** 找連結文字的 ]（略過跳脫字元） */
function findLabelEnd(text: string, from: number, limit: number): number {
  for (let j = from; j < limit; j++) {
    if (text[j] === '\\' && ESCAPABLE.has(text[j + 1])) j++
    else if (text[j] === ']') return j
  }
  return -1
}

/** 一組行內格式記號：開頭與結尾記號在原始文字中的範圍 */
export interface MarkPair {
  mark: Mark
  open: [number, number]
  close: [number, number]
}

interface Result {
  leaves: InlineLeaf[]
  markers: [number, number][]
  pairs: MarkPair[]
}

function parseRange(text: string, from: number, to: number, marks: Mark[], link: string | undefined, result: Result) {
  let buffer = ''
  let bufferStart = from
  const flush = () => {
    if (buffer) result.leaves.push({ text: buffer, start: bufferStart, marks, ...(link ? { link } : {}) })
    buffer = ''
  }
  const literal = (c: string, raw: number) => {
    if (buffer && bufferStart + buffer.length !== raw) flush()
    if (!buffer) bufferStart = raw
    buffer += c
  }
  const marker = (start: number, end: number) => result.markers.push([start, end])

  let i = from
  let limit = -1
  while (i < to) {
    // 換到下一行時才重新找行尾，單行很長時不重複搜尋
    if (i > limit) {
      const lineEnd = text.indexOf('\n', i)
      limit = lineEnd < 0 || lineEnd > to ? to : lineEnd
    }
    const c = text[i]
    if (c === '\\' && i + 1 < to && ESCAPABLE.has(text[i + 1])) {
      marker(i, i + 1)
      literal(text[i + 1], i + 1)
      i += 2
      continue
    }
    if (c === '`') {
      const end = text.indexOf('`', i + 1)
      if (end > i + 1 && end < limit) {
        flush()
        marker(i, i + 1)
        marker(end, end + 1)
        result.pairs.push({ mark: 'code', open: [i, i + 1], close: [end, end + 1] })
        result.leaves.push({ text: text.slice(i + 1, end), start: i + 1, marks: [...marks, 'code'], ...(link ? { link } : {}) })
        i = end + 1
        continue
      }
    }
    const pair = (['**', '~~', '*'] as const).find((m) => text.startsWith(m, i))
    if (pair && !isSpace(text[i + pair.length])) {
      const end = findClose(text, i + pair.length, limit, pair)
      if (end > i + pair.length) {
        flush()
        marker(i, i + pair.length)
        marker(end, end + pair.length)
        const mark: Mark = pair === '**' ? 'bold' : pair === '~~' ? 'strike' : 'italic'
        result.pairs.push({ mark, open: [i, i + pair.length], close: [end, end + pair.length] })
        parseRange(text, i + pair.length, end, [...marks, mark], link, result)
        i = end + pair.length
        continue
      }
    }
    if (c === '[' && !link) {
      const labelEnd = findLabelEnd(text, i + 1, limit)
      const urlEnd = labelEnd > i && text[labelEnd + 1] === '(' ? text.indexOf(')', labelEnd + 2) : -1
      const url = urlEnd > 0 && urlEnd < limit ? text.slice(labelEnd + 2, urlEnd) : ''
      if (labelEnd > i + 1 && SAFE_LINK.test(url)) {
        flush()
        marker(i, i + 1)
        marker(labelEnd, urlEnd + 1)
        parseRange(text, i + 1, labelEnd, marks, url, result)
        i = urlEnd + 1
        continue
      }
    }
    literal(c, i)
    i++
  }
  flush()
}

function parse(text: string): Result {
  const result: Result = { leaves: [], markers: [], pairs: [] }
  parseRange(text, 0, text.length, [], undefined, result)
  return result
}

/**
 * 解析行內 Markdown：**粗體**、*斜體*、~~刪除線~~、`程式碼`、[文字](網址)；
 * 記號不跨行，網址只接受 http、https、mailto，\ 跳脫記號字元
 */
export function parseInline(text: string): InlineLeaf[] {
  return parse(text).leaves
}

/** 原始文字中記號字元的範圍（編輯時加淺色標示） */
export function inlineMarkers(text: string): [number, number][] {
  return parse(text).markers.sort((a, b) => a[0] - b[0])
}

/** 文字中的行內格式記號配對（粗體、斜體、刪除線、程式碼），外層在前 */
export function markPairs(text: string): MarkPair[] {
  return parse(text).pairs
}

/** 顯示文字中的位置換算回原始文字的位置 */
export function rawOffset(leaves: InlineLeaf[], leafIndex: number, offset: number): number {
  const leaf = leaves[leafIndex]
  return leaf ? leaf.start + Math.min(offset, leaf.text.length) : 0
}
