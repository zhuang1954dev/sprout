import type { Segment } from './model'
import { isNoteLine, joinLines, splitLines, unitLength } from './noteLines'
import type { Line } from './noteLines'
import { NOTE_MARKER } from './noteMarker'

const text = (value: string): Segment => ({ type: 'text', text: value })

/** 一行在第 at 個字（編輯器單位）切成前後兩段 */
function splitLineAt(line: Line, at: number): [Line, Line] {
  const before: Line = []
  const after: Line = []
  let pos = 0
  for (const segment of line) {
    const length = segment.type === 'text' ? segment.text.length : 1
    if (pos + length <= at) before.push(segment)
    else if (pos >= at) after.push(segment)
    else if (segment.type === 'text') {
      before.push(text(segment.text.slice(0, at - pos)))
      after.push(text(segment.text.slice(at - pos)))
    }
    pos += length
  }
  return [before, after]
}

const lineStarts = (lines: Line[]) => {
  const starts: number[] = []
  let pos = 0
  for (const line of lines) {
    starts.push(pos)
    pos += unitLength(line) + 1
  }
  return starts
}

/** 只有備註記號或沒有字 */
const onlyMarker = (line: Line, note: boolean) => {
  const value = line.map((segment) => (segment.type === 'text' ? segment.text : '\uFFFC')).join('')
  return value === (note ? NOTE_MARKER : '')
}

/**
 * 編輯器內容（編輯器單位）中插入程式碼區塊：
 * 有選取（start < end）時，第 start 到 end 所在的行前後加上 ``` 記號行；
 * 選取範圍同時有一般行與備註行時回傳 null；備註行的記號行也加 `> `，游標在最後一行選取內容的行尾。
 * 沒有選取時，在游標處插入空的程式碼區塊：游標前後有文字時分到上一行與下一行，游標放在區塊內的空行。
 */
export function insertCodeBlock(content: Segment[], start: number, end: number): { content: Segment[]; caret: number } | null {
  const lines = splitLines(content)
  const starts = lineStarts(lines)
  const lineOf = (pos: number) => starts.findLastIndex((from) => from <= pos)

  if (start < end) {
    const first = lineOf(start)
    // 選取結束在下一行行首時（例如三擊選取整行），不包含那一行
    const last = Math.max(first, lineOf(end) - (end === starts[lineOf(end)] ? 1 : 0))
    const selected = lines.slice(first, last + 1)
    const note = isNoteLine(selected[0])
    if (selected.some((line) => isNoteLine(line) !== note)) return null
    const fence: Line = [text(note ? '> ```' : '```')]
    const next = [...lines.slice(0, first), fence, ...selected, fence, ...lines.slice(last + 1)]
    const caret = lineStarts(next)[last + 1] + unitLength(next[last + 1])
    return { content: joinLines(next), caret }
  }

  const index = lineOf(start)
  const line = lines[index]
  const note = isNoteLine(line)
  const prefix = note ? '> ' : ''
  const [before, after] = splitLineAt(line, start - starts[index])
  const block: Line[] = [[text(`${prefix}\`\`\``)], [text(prefix)], [text(`${prefix}\`\`\``)]]
  const head = onlyMarker(before, note) ? [] : [before]
  const tail = after.length === 0 ? [] : [note ? [text('> '), ...after] : after]
  const next = [...lines.slice(0, index), ...head, ...block, ...tail, ...lines.slice(index + 1)]
  const inner = index + head.length + 1
  return { content: joinLines(next), caret: lineStarts(next)[inner] + prefix.length }
}
