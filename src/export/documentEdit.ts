import { codeBlockRanges } from '../core/codeBlock'
import type { NoteConvertMode } from '../core/noteLines'

/** 對整張 Markdown 的修改：依序取代 [from, to) 的文字，caret 為修改後的游標 */
export interface DocumentChange {
  from: number
  to: number
  insert: string
  caret: number
}

interface Line {
  text: string
  start: number
  /** 在程式碼區塊裡 */
  code: boolean
}

const HEADING = /^#{1,6}(?=[ \t]|$)/
const ITEM = /^([ \t]*)[-*+](?=[ \t]|$)/

function linesOf(text: string): Line[] {
  const codes = codeBlockRanges(text)
  let start = 0
  return text.split('\n').map((line) => {
    const at = start
    start += line.length + 1
    return { text: line, start: at, code: codes.some((range) => at >= range.start && at < range.end) }
  })
}

const startsNode = (line: Line) => !line.code && (HEADING.test(line.text) || ITEM.test(line.text))
const isBlank = (line: Line) => line.text.trim() === ''
const isQuote = (line: Line) => /^[ \t]*>/.test(line.text)

/** pos 所在的節點：第一行、內容最後一行（不含空行），以及內容的縮排（清單項目才有） */
function nodeAt(lines: Line[], pos: number): { at: number; first: number; last: number; indent: string } {
  const at = lines.findLastIndex((line) => line.start <= pos)
  let first = at
  while (first > 0 && !startsNode(lines[first])) first--
  let last = first
  while (last + 1 < lines.length && !startsNode(lines[last + 1])) last++
  while (last > first && isBlank(lines[last])) last--
  const item = ITEM.exec(lines[first].text)
  return { at, first, last, indent: item ? `${item[1]}  ` : '' }
}

/** 在游標所在節點的內容最後新增一行空白備註，游標在備註裡 */
export function insertDocumentNote(text: string, pos: number): DocumentChange {
  const lines = linesOf(text)
  const { last, indent } = nodeAt(lines, pos)
  const from = lines[last].start + lines[last].text.length
  const insert = `${isQuote(lines[last]) ? '\n' : '\n\n'}${indent}> `
  return { from, to: from, insert, caret: from + insert.length }
}

/**
 * 把 [start, end] 起的行轉為同一個節點的備註：below 到節點內容最後，paragraph 到空行為止，line 為選取的行。
 * 節點的第一行（標題或清單項目）不轉；沒有可以轉的行時回傳 null
 */
export function convertDocumentNote(text: string, start: number, end: number, mode: NoteConvertMode): DocumentChange | null {
  const lines = linesOf(text)
  const node = nodeAt(lines, start)
  const first = Math.max(node.at, startsNode(lines[node.first]) ? node.first + 1 : node.first)
  let last = node.last
  if (mode === 'line') last = Math.min(last, nodeAt(lines, end).at)
  if (mode === 'paragraph') {
    let until = first
    while (until < last && !isBlank(lines[until + 1])) until++
    last = Math.min(last, until)
  }
  while (last > first && isBlank(lines[last])) last--
  if (first > last || isBlank(lines[first])) return null
  const target = lines.slice(first, last + 1)
  const insert = target
    .map((line) => {
      if (isQuote(line)) return line.text
      const body = line.text.startsWith(node.indent) ? line.text.slice(node.indent.length) : line.text.trimStart()
      return `${node.indent}> ${body}`.trimEnd()
    })
    .join('\n')
  const from = target[0].start
  const to = lines[last].start + lines[last].text.length
  return insert === text.slice(from, to) ? null : { from, to, insert, caret: from + insert.split('\n')[0].length }
}
