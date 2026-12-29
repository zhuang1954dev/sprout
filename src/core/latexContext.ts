import { deleteBracketPair, typeBracket } from './latexBrackets'
import type { TextEdit } from './latexInput'
import { isEscaped } from './latexInput'
import { formulaRanges } from './plainTextFormula'

/** 編輯器文字中代表圖片的字元；公式不跨過圖片 */
const IMAGE = '￼'

/**
 * 游標所在公式的範圍 [開頭的 $, 結尾的 $ 或行尾)；不在公式內時為 null。
 * 還沒打結尾的 $ 也算（例如 `$\fr`）：在游標處補上結尾後，依現有公式規則判斷是否成為公式
 */
export function latexRegion(text: string, caret: number): [number, number] | null {
  const base = text.lastIndexOf(IMAGE, caret - 1) + 1
  const before = text.slice(base, caret)
  for (const closing of ['x$$', 'x$']) {
    const source = before + closing
    const range = formulaRanges(source).at(-1)
    if (!range || range[1] !== source.length || range[0] >= before.length) continue
    let end = caret
    while (end < text.length && text[end] !== '\n' && !(text[end] === '$' && !isEscaped(text, end))) end++
    return [base + range[0], end]
  }
  return null
}

const shift = (edit: TextEdit | null, by: number): TextEdit | null =>
  edit && { ...edit, from: edit.from + by, to: edit.to + by, caret: edit.caret + by }

/** 只看公式內的括號（規則見 latexBrackets）；選取範圍超出公式時不處理 */
export function typeBracketIn([start, end]: [number, number], text: string, from: number, to: number, char: string): TextEdit | null {
  if (to > end) return null
  return shift(typeBracket(text.slice(start, end), from - start, to - start, char), start)
}

export function deleteBracketPairIn([start, end]: [number, number], text: string, caret: number): TextEdit | null {
  return shift(deleteBracketPair(text.slice(start, end), caret - start), start)
}
