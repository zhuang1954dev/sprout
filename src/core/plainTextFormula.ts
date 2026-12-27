import { codeBlockRanges } from './codeBlock'
import { contentEquals, normalizeContent } from './content'
import type { Segment } from './model'

/** 開頭、結尾記號與是否為區塊公式 */
const PAIRS: [string, string, boolean][] = [
  ['$$', '$$', true],
  ['\\[', '\\]', true],
  ['\\(', '\\)', false],
]

const isSpace = (c: string | undefined) => c === undefined || /\s/.test(c)
const isDigit = (c: string | undefined) => c !== undefined && /[0-9]/.test(c)

/** 找單一 $ 的結尾：前一字不是空白、後一字不是數字；不跨行 */
function findInlineEnd(text: string, from: number): number {
  for (let j = from; j < text.length; j++) {
    const c = text[j]
    if (c === '\n') return -1
    if (c === '\\') {
      j++
      continue
    }
    if (c === '$' && !isSpace(text[j - 1]) && !isDigit(text[j + 1])) return j
  }
  return -1
}

/** 第 index 個字所在的行是否為備註行（行首為 >） */
function inNoteLine(text: string, index: number): boolean {
  return text.startsWith('>', text.lastIndexOf('\n', index - 1) + 1)
}

/**
 * 區塊公式記號之間的原始碼轉為 LaTeX：保留原本的空白與換行（轉回文字時不變）；只有空白、或之間有空行時不是公式（回傳空字串）。
 * 開頭在備註行時，後續各行也要是備註行，去掉行首的 > 與其後一個空白；開頭不在備註行時，後續各行不能是備註行
 */
function displayLatex(raw: string, note: boolean): string {
  const [first, ...rest] = raw.split('\n')
  const lines = [first]
  for (const line of rest) {
    if (line.startsWith('>') !== note) return ''
    lines.push(note ? line.slice(line.startsWith('> ') ? 2 : 1) : line)
  }
  // 第一行與最後一行是記號所在的行，可以只有記號；中間的行是空行時不是公式
  if (lines.slice(1, -1).some((line) => line.trim() === '')) return ''
  const latex = lines.join('\n')
  return latex.trim() ? latex : ''
}

type Token = { kind: 'text'; text: string } | { kind: 'formula'; latex: string; display: boolean; start: number; end: number }

/** 掃描純文字，公式附原始碼範圍 [start, end)；程式碼區塊內的文字不轉換，公式也不跨進程式碼區塊 */
function scanFormulaText(text: string): Token[] {
  const tokens: Token[] = []
  const codes = codeBlockRanges(text)
  const codeAt = new Map(codes.map((code) => [code.start, code.end]))
  const crossesCode = (from: number, to: number) => codes.some((code) => code.start > from && code.start < to)
  let i = 0
  outer: while (i < text.length) {
    const codeEnd = codeAt.get(i)
    if (codeEnd !== undefined && codeEnd > i) {
      tokens.push({ kind: 'text', text: text.slice(i, codeEnd) })
      i = codeEnd
      continue
    }
    if (text.startsWith('\\$', i)) {
      tokens.push({ kind: 'text', text: '$' })
      i += 2
      continue
    }
    for (const [open, close, display] of PAIRS) {
      if (!text.startsWith(open, i)) continue
      const end = text.indexOf(close, i + open.length)
      if (end < 0 || crossesCode(i, end)) continue
      const raw = text.slice(i + open.length, end)
      const latex = display ? displayLatex(raw, inNoteLine(text, i)) : raw.trim()
      if (latex) {
        tokens.push({ kind: 'formula', latex, display, start: i, end: end + close.length })
        i = end + close.length
        continue outer
      }
    }
    if (text[i] === '$' && !isSpace(text[i + 1])) {
      const end = findInlineEnd(text, i + 1)
      if (end > i + 1) {
        tokens.push({ kind: 'formula', latex: text.slice(i + 1, end), display: false, start: i, end: end + 1 })
        i = end + 1
        continue
      }
    }
    tokens.push({ kind: 'text', text: text[i] })
    i++
  }
  return tokens
}

/** 程式碼區塊以外的 \$ 換成 $（外部貼上與 Markdown 套用時，AI 對話複製的內容常把公式的 $ 跳脫） */
function unescapeDollars(text: string): string {
  let result = ''
  let last = 0
  for (const code of codeBlockRanges(text)) {
    result += text.slice(last, code.start).replaceAll('\\$', '$') + text.slice(code.start, code.end)
    last = code.end
  }
  return result + text.slice(last).replaceAll('\\$', '$')
}

/**
 * 純文字轉內容：$...$、\(...\) 成為行內公式；$$...$$、\[...\] 成為區塊公式（可跨行，之間有空行時不是公式）。
 * $ 後接空白或結尾 $ 後接數字不視為公式；\$ 為錢號，unescapeDollar 時先把 \$ 換成 $ 再判斷。
 */
export function parseFormulaText(text: string, unescapeDollar = false): Segment[] {
  return normalizeContent(
    scanFormulaText(unescapeDollar ? unescapeDollars(text) : text).map(
      (token): Segment =>
        token.kind === 'text'
          ? { type: 'text', text: token.text }
          : token.display
            ? { type: 'formula', latex: token.latex, display: true }
            : { type: 'formula', latex: token.latex },
    ),
  )
}

/** 文字中會轉為公式的原始碼範圍 [start, end) */
export function formulaRanges(text: string): [number, number][] {
  return scanFormulaText(text).flatMap((token) => (token.kind === 'formula' ? [[token.start, token.end]] : []))
}

/** 文字片段中的 $...$ 轉為公式（圖片不變） */
export function textToFormula(content: Segment[]): Segment[] {
  return normalizeContent(
    content.flatMap((segment) => (segment.type === 'text' ? parseFormulaText(segment.text) : [segment])),
  )
}

/**
 * 公式轉為 $latex$（區塊公式為 $$latex$$）文字，供編輯器以文字修改；
 * 原有文字會被誤判為公式時（或 escapeAll），文字中的 $ 改寫為 \$，轉回後仍是錢號
 */
export function formulaToText(content: Segment[], escapeAll = false): Segment[] {
  return convertToText(content, escapeAll || needsEscape(content))
}

const escapeDollar = (text: string) => text.replaceAll('$', '\\$')

/**
 * 每個片段在編輯器中的文字（圖片為 null）。
 * 備註行（行首為 >）中的多行區塊公式，換行後補上 `> `，讓每一行仍是備註行
 */
function sources(content: Segment[], escape: boolean): (string | null)[] {
  let lineStart = true
  let noteLine = false
  return content.map((segment) => {
    if (segment.type === 'text') {
      segment.text.split('\n').forEach((part, i) => {
        if (i > 0) lineStart = true
        if (lineStart && part) {
          noteLine = part.startsWith('>')
          lineStart = false
        }
      })
      return escape ? escapeDollar(segment.text) : segment.text
    }
    if (lineStart) {
      noteLine = false
      lineStart = false
    }
    if (segment.type === 'image') return null
    if (!segment.display) return `$${segment.latex}$`
    return `$$${noteLine ? segment.latex.replaceAll('\n', '\n> ') : segment.latex}$$`
  })
}

function convertToText(content: Segment[], escape: boolean): Segment[] {
  const texts = sources(content, escape)
  return normalizeContent(content.map((segment, i): Segment => (texts[i] === null ? segment : { type: 'text', text: texts[i]! })))
}

function needsEscape(content: Segment[]): boolean {
  return !contentEquals(textToFormula(convertToText(content, false)), normalizeContent(content))
}

/**
 * 內容位置（第 segment 個片段的第 offset 個字；公式／圖片 offset 0 為前、1 為後）
 * 換算成 formulaToText 後的位置：文字與 $latex$ 每字算 1，圖片算 1
 */
export function editableOffset(content: Segment[], segment: number, offset: number): number {
  const escape = needsEscape(content)
  const texts = sources(content, escape)
  const size = (i: number) => texts[i]?.length ?? 1
  let units = 0
  for (let i = 0; i < segment && i < content.length; i++) units += size(i)
  const current = content[segment]
  if (current?.type === 'text') units += (escape ? escapeDollar(current.text.slice(0, offset)) : current.text.slice(0, offset)).length
  else if (current && offset > 0) units += size(segment)
  return units
}
