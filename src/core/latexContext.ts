import { deleteBracketPair, typeBracket } from './latexBrackets'
import type { TextEdit } from './latexInput'
import { isEscaped } from './latexInput'
import { insideCode } from './codeBlock'
import { normalizeContent } from './content'
import type { Segment } from './model'
import { formulaRanges, formulasIn } from './plainTextFormula'

/** 編輯器文字中代表圖片的字元；公式不跨過圖片 */
const IMAGE = '￼'

/**
 * 游標所在公式的範圍 [開頭的 $, 結尾的 $ 或行尾)；不在公式內時為 null。
 * 還沒打結尾的 $ 也算（例如 `$\fr`）：在游標處補上結尾後，依現有公式規則判斷是否成為公式
 */
export function latexRegion(text: string, caret: number): [number, number] | null {
  const opening = openingBefore(text, caret)
  if (!opening) return null
  let end = caret
  while (end < text.length && text[end] !== '\n' && !(text[end] === '$' && !isEscaped(text, end))) end++
  return [opening.start, end]
}

/** 游標前還沒結束的公式開頭 */
function openingBefore(text: string, caret: number): { start: number; display: boolean } | null {
  const base = text.lastIndexOf(IMAGE, caret - 1) + 1
  const before = text.slice(base, caret)
  for (const closing of ['x$$', 'x$']) {
    const source = before + closing
    const range = formulaRanges(source).at(-1)
    if (!range || range[1] !== source.length || range[0] >= before.length) continue
    return { start: base + range[0], display: closing === 'x$$' }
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

/** 編輯中的公式；範圍 [start, end) 包含前後各 mark 個字的記號 */
export interface EditingFormula {
  start: number
  end: number
  mark: number
  display: boolean
  latex: string
}

const markLength = (text: string, start: number) => (text[start] === '$' && text[start + 1] !== '$' ? 1 : 2)

/** 游標後第一個結尾記號的位置；途中遇到圖片、換行（行內）或空行（區塊）時沒有結尾 */
function closingAfter(text: string, caret: number, display: boolean): number | null {
  for (let i = caret; i < text.length; i++) {
    if (text[i] === IMAGE || (text[i] === '\n' && (!display || text[i + 1] === '\n'))) return null
    if (text[i] !== '$' || isEscaped(text, i)) continue
    // 結尾的 $ 後接數字時是錢號，例如「$5 到 $6」
    if (display ? text[i + 1] !== '$' : /\d/.test(text[i + 1] ?? '')) return null
    return i
  }
  return null
}

/**
 * 選取範圍（或游標）所在、前後都有 $ 的公式；不在公式內時為 null。
 * 還不成立的公式也算，例如剛插入的 `$$`（游標在中間）與打到一半的 `$\alpha $`
 */
export function formulaAt(text: string, from: number, to = from): EditingFormula | null {
  for (const { start, end, latex, display } of formulasIn(text)) {
    const mark = markLength(text, start)
    if (start + mark <= from && to <= end - mark) return { start, end, mark, display, latex }
  }
  if (from !== to || insideCode(text, from, from)) return null
  const opening = openingBefore(text, from)
  const closing = opening && closingAfter(text, from, opening.display)
  if (!opening || closing === null) return null
  const mark = opening.display ? 2 : 1
  return {
    start: opening.start,
    end: closing + mark,
    mark,
    display: opening.display,
    latex: text.slice(opening.start + mark, closing).replaceAll('\n> ', '\n'),
  }
}

/** 內容中還是文字的編輯中公式（source 為含 $ 的原始碼）換成公式，用來顯示渲染結果 */
export function withEditingFormula(content: Segment[], { latex, display }: EditingFormula, source: string): Segment[] {
  const index = content.findIndex((segment) => segment.type === 'text' && segment.text.includes(source))
  const segment = content[index]
  if (segment?.type !== 'text') return content
  const at = segment.text.indexOf(source)
  const formula: Segment = display ? { type: 'formula', latex, display } : { type: 'formula', latex }
  return content.toSpliced(
    index,
    1,
    ...normalizeContent([{ type: 'text', text: segment.text.slice(0, at) }, formula, { type: 'text', text: segment.text.slice(at + source.length) }]),
  )
}

/** $ 前後緊接這些字時會變成別的意思（跳脫、區塊公式、錢號），以空白隔開 */
const spaceAfter = (next: string | undefined) => (/[\d$]/.test(next ?? '') ? ' ' : '')
const spaceBefore = (previous: string | undefined) => (previous === '$' || previous === '\\' ? ' ' : '')

/** 文字中不屬於公式與程式碼區塊、也沒有跳脫的 $ 的位置，由後往前 */
function strayDollars(text: string): number[] {
  const formulas = formulaRanges(text)
  return [...text.matchAll(/\$/g)]
    .map(({ index }) => index)
    .filter((at) => !isEscaped(text, at) && !insideCode(text, at, at + 1) && !formulas.some(([start, end]) => at >= start && at < end))
    .reverse()
}

/** 在游標處插入空的行內公式，游標在中間；選取一行內的文字時以它作為公式的內容。已經在公式內時為 null */
export function insertFormulaAt(text: string, from: number, to: number): TextEdit | null {
  if (formulaAt(text, from, to)) return null
  const selected = text.slice(from, to)
  const latex = /[\n$\uFFFC]/.test(selected) ? '' : selected.trim()
  const start = latex ? from + selected.indexOf(latex) : to
  const end = start + latex.length
  const before = spaceBefore(text[start - 1])
  const after = spaceAfter(text[end])
  const plain: TextEdit = { from: start, to: end, insert: `${before}$${latex}$${after}`, caret: start + before.length + 1 + latex.length }
  /** 插入在 previous 後面的公式是否成立；還沒填內容時以 x 代表 */
  const holds = (previous: string) =>
    formulasIn(`${previous}${before}$${latex || 'x'}$${after}${text.slice(end)}`).some((formula) => formula.start === previous.length + before.length && !formula.display)
  // 前面單獨的 $（例如「$5」）會和新的 $ 配成一組時，由近到遠加上跳脫，直到新的公式成立
  let previous = text.slice(0, start)
  if (holds(previous)) return plain
  for (const at of strayDollars(previous)) {
    previous = `${previous.slice(0, at)}\\${previous.slice(at)}`
    if (holds(previous)) return { ...plain, from: at, insert: previous.slice(at) + plain.insert, caret: plain.caret + previous.length - start }
  }
  return plain
}

/** 換成行內（$...$）或區塊（$$...$$）公式，游標留在公式裡原本的地方；行內公式不能換行，換行改為空白 */
export function setFormulaDisplay(text: string, { start, end, mark }: EditingFormula, display: boolean, caret: number): TextEdit {
  const source = text.slice(start + mark, end - mark)
  const before = source.slice(0, caret - start - mark)
  const oneLine = (value: string) => value.replace(/\n(?:> )?/g, ' ')
  const latex = display ? source : oneLine(source).trim()
  const at = display ? before.length : Math.min(oneLine(before).trimStart().length, latex.length)
  const sign = display ? '$$' : '$'
  return { from: start, to: end, insert: `${sign}${latex}${sign}${display ? '' : spaceAfter(text[end])}`, caret: start + sign.length + at }
}

/** 在公式最後打 $ 時跳過已有的結尾記號；不需處理時為 null */
export function typeDollar(text: string, from: number, to: number): TextEdit | null {
  if (from !== to || text[from] !== '$') return null
  const closing = formulasIn(text).some(({ start, end }) => from < end && from >= end - markLength(text, start))
  return closing ? { from: from + 1, to: from + 1, insert: '', caret: from + 1 } : null
}

/** 在空的公式裡按 Backspace 時，前後的記號一起刪除；不需處理時為 null */
export function deleteEmptyFormula(text: string, caret: number): TextEdit | null {
  const formula = formulaAt(text, caret)
  if (!formula || formula.end - formula.start !== formula.mark * 2) return null
  return { from: formula.start, to: formula.end, insert: '', caret: formula.start }
}
