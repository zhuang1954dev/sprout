import { insertsIntoCode } from './codeBlock'
import { normalizeContent } from './content'
import type { Segment } from './model'
import { noteLineRanges } from './noteLineEdit'
import { unitLength } from './noteLines'
import { formulaSource, formulaToText } from './plainTextFormula'

/** 編輯器內容中 [from, to) 的部分（編輯器單位：每字 1、圖片 1） */
function sliceUnits(content: Segment[], from: number, to: number): Segment[] {
  let pos = 0
  return content.flatMap((segment): Segment[] => {
    const start = pos
    pos += unitLength([segment])
    if (segment.type === 'text') return [{ type: 'text', text: segment.text.slice(Math.max(0, from - start), Math.max(0, to - start)) }]
    return start >= from && pos <= to ? [segment] : []
  })
}

/** 第二行起補上「> 」；已經以「> 」開頭的行不重複加 */
const continueNote = (content: Segment[]): Segment[] =>
  content.map((segment) => (segment.type === 'text' ? { type: 'text', text: segment.text.replace(/\n(?!> )/g, '\n> ') } : segment))

/**
 * 編輯器內容（公式已是 $...$）中，以 inserted 取代 [start, end)（編輯器單位），caret 為插入內容之後的位置。
 * - 公式寫成 $...$，文字中的錢號寫成 \$；在程式碼區塊裡則照原文
 * - 在備註行的記號之後插入多行時，每一行都留在備註中
 */
export function insertContent(
  content: Segment[],
  start: number,
  end: number,
  inserted: Segment[],
): { content: Segment[]; caret: number } {
  const text = content.map((segment) => (segment.type === 'text' ? segment.text : '\uFFFC')).join('')
  const source = insertsIntoCode(text, start, end) ? formulaSource(inserted) : formulaToText(inserted, true)
  const note = noteLineRanges(text).some(({ line, marker }) => start >= marker[1] && start <= line[1])
  const added = note ? continueNote(source) : source
  return {
    content: normalizeContent([...sliceUnits(content, 0, start), ...added, ...sliceUnits(content, end, Infinity)]),
    caret: start + unitLength(added),
  }
}
