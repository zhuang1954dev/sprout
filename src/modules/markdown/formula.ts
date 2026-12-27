import { findImage, mapOutsideCode } from './syntax'
import type { MarkdownOptions } from './types'

type ScanOptions = Pick<MarkdownOptions, 'image'>

/** 原文中的公式，範圍 [start, end) 含記號 */
export interface FormulaRange {
  start: number
  end: number
  latex: string
  display: boolean
}

/** 開頭、結尾記號與是否為區塊公式；單一 $ 的規則不同，另外處理 */
const PAIRS: [string, string, boolean][] = [
  ['$$', '$$', true],
  ['\\[', '\\]', true],
  ['\\(', '\\)', false],
]

const isSpace = (c: string | undefined) => c === undefined || /\s/.test(c)
const isDigit = (c: string | undefined) => c !== undefined && /[0-9]/.test(c)

/** 找單一 $ 的結尾：前一字不是空白、後一字不是數字；不跨行 */
function findDollarEnd(text: string, from: number): number {
  for (let j = from; j < text.length; j++) {
    const c = text[j]
    if (c === '\n') return -1
    if (c === '\\') j++
    else if (c === '$' && !isSpace(text[j - 1]) && !isDigit(text[j + 1])) return j
  }
  return -1
}

/** at 位置開始的公式；不是公式時為 null */
function formulaAt(text: string, at: number): FormulaRange | null {
  for (const [open, close, display] of PAIRS) {
    if (!text.startsWith(open, at)) continue
    const end = text.indexOf(close, at + open.length)
    if (end < 0) continue
    const raw = text.slice(at + open.length, end)
    if (raw.trim() === '') continue
    // 第一行與最後一行是記號所在的行；區塊公式中間有空行時不是公式
    if (display && raw.split('\n').slice(1, -1).some((line) => line.trim() === '')) continue
    return { start: at, end: end + close.length, latex: display ? raw : raw.trim(), display }
  }
  if (text[at] !== '$' || isSpace(text[at + 1])) return null
  const end = findDollarEnd(text, at + 1)
  return end > at + 1 ? { start: at, end: end + 1, latex: text.slice(at + 1, end), display: false } : null
}

interface ScanResult {
  formulas: FormulaRange[]
  dollars: number[]
}

/** 掃描公式與不屬於公式的 $；`\$` 是錢號，不列入。公式不包含圖片，圖片前後分開掃描 */
function scan(text: string, { image: images = true }: ScanOptions): ScanResult {
  const result: ScanResult = { formulas: [], dollars: [] }
  let from = 0
  for (let at = images ? text.indexOf('![') : -1; at >= 0; at = text.indexOf('![', at)) {
    const lineEnd = text.indexOf('\n', at)
    const image = findImage(text, at, lineEnd < 0 ? text.length : lineEnd)
    if (image) {
      scanPart(text.slice(from, at), from, result)
      from = image.end
    }
    at = image?.end ?? at + 2
  }
  scanPart(text.slice(from), from, result)
  return result
}

/** 掃描沒有圖片的一段文字，offset 為這一段在原文中的位置 */
function scanPart(text: string, offset: number, { formulas, dollars }: ScanResult) {
  let i = 0
  while (i < text.length) {
    if (text.startsWith('\\$', i)) {
      i += 2
      continue
    }
    const formula = text[i] === '$' || text[i] === '\\' ? formulaAt(text, i) : null
    if (formula) {
      formulas.push({ ...formula, start: formula.start + offset, end: formula.end + offset })
      i = formula.end
      continue
    }
    if (text[i] === '$') dollars.push(i + offset)
    i++
  }
}

export const findFormulas = (text: string, options: ScanOptions = {}): FormulaRange[] => scan(text, options).formulas

/** 公式換成同樣長度的一般字元（保留換行），用來判斷其他語法的記號 */
export function maskFormulas(text: string, formulas: FormulaRange[]): string {
  let result = ''
  let last = 0
  for (const { start, end } of formulas) {
    result += text.slice(last, start) + text.slice(start, end).replace(/[^\n]/g, '\uFFFC')
    last = end
  }
  return result + text.slice(last)
}

/** 不屬於公式的 $ 改寫為 \$ */
export function escapeDollars(text: string, options: ScanOptions = {}): string {
  let result = ''
  let last = 0
  for (const at of scan(text, options).dollars) {
    result += `${text.slice(last, at)}\\`
    last = at
  }
  return result + text.slice(last)
}

/** 程式碼區塊以外的 \$ 換成 $ */
export const unescapeDollars = (text: string): string => mapOutsideCode(text, (part) => part.replaceAll('\\$', '$'))
