import { isNoteText } from './noteMarker'
import { findFormulas } from '@zhuang1954dev/markdown'
import type { FormulaRange } from '@zhuang1954dev/markdown'
import { codeBlockRanges, textParts } from './codeBlock'
import { contentEquals, normalizeContent } from './content'
import type { Segment } from './model'

type Token = { type: 'code'; start: number; end: number } | ({ type: 'formula' } & FormulaRange)

/**
 * 依序找出文字中的程式碼區塊與公式，範圍 [start, end) 為原文的位置。
 * 程式碼區塊內不是公式；備註行中的多行區塊公式，後續各行的備註記號不屬於公式
 */
function scanText(text: string): Token[] {
  return textParts(text).flatMap(({ code, lines }): Token[] => {
    if (code) return [{ type: 'code', start: lines[0].start, end: lines[lines.length - 1].end }]
    let index = 0
    let base = 0
    /** 去掉備註記號後的位置換算回原文；依序呼叫，位置只會往後 */
    const toRaw = (at: number) => {
      while (at > base + lines[index].body.length) base += lines[index++].body.length + 1
      return lines[index].bodyStart + at - base
    }
    return findFormulas(lines.map((line) => line.body).join('\n'), { image: false }).map((formula) => ({
      ...formula,
      type: 'formula',
      start: toRaw(formula.start),
      end: toRaw(formula.end),
    }))
  })
}

const isSpace = (c: string | undefined) => c === undefined || /\s/.test(c)
const isDigit = (c: string | undefined) => c !== undefined && /[0-9]/.test(c)

/** 公式中 \ 後接標點拿掉一個 \（AI 對話複製時在標點前加了 \，例：\\% → \%、\< → <） */
const unescapeLatex = (latex: string) => latex.replace(/\\([!-/:-@[-`{-~])/g, '$1')

/** \$\$...\$\$ 的結尾位置；之間有空行或內容是空的時不是公式 */
function findEscapedDisplayEnd(text: string, from: number): number {
  const end = text.indexOf('\\$\\$', from)
  if (end < 0) return -1
  const raw = text.slice(from, end)
  if (raw.trim() === '' || raw.split('\n').slice(1, -1).some((line) => line.trim() === '')) return -2
  return end
}

/**
 * \$...\$ 的結尾位置：下一個 \$ 前一字不是空白、後一字不是數字時是結尾；
 * 不是結尾的 \$ 或換行先出現時，開頭的 \$ 沒有配對（是錢號）
 */
function findEscapedInlineEnd(text: string, from: number): number {
  for (let j = from; j < text.length; j++) {
    if (text[j] === '\n') return -1
    if (text.startsWith('\\$', j)) return !isSpace(text[j - 1]) && !isDigit(text[j + 2]) ? j : -1
    if (text[j] === '\\') j++
  }
  return -1
}

/** 沒有程式碼區塊的一段文字：成為公式記號的 \$ 換成 $，公式內容去掉多加的 \；其餘 \$ 保留 */
function resolvePart(text: string): string {
  let result = ''
  let last = 0
  let noDisplayEnd = false
  let i = 0
  while (i < text.length) {
    if (text[i] !== '\\') {
      i++
      continue
    }
    if (text[i + 1] !== '$') {
      i += 2
      continue
    }
    let open = 2
    let end = -1
    if (!noDisplayEnd && text.startsWith('\\$\\$', i)) {
      end = findEscapedDisplayEnd(text, i + 4)
      if (end === -1) noDisplayEnd = true
      if (end >= 0) open = 4
    }
    if (end < 0 && !isSpace(text[i + 2])) end = findEscapedInlineEnd(text, i + 2)
    if (end === i + 2) end = -1
    if (end < 0) {
      i += 2
      continue
    }
    const mark = open === 4 ? '$$' : '$'
    result += text.slice(last, i) + mark + unescapeLatex(text.slice(i + open, end)) + mark
    i = last = end + open
  }
  return result + text.slice(last)
}

/**
 * AI 對話複製的內容常把公式的 $ 寫成 \$：程式碼區塊以外，成為公式記號的 \$ 換成 $，
 * 公式內 \ 後接標點拿掉一個 \；沒有配對的 \$ 保留（之後顯示為錢號）。一次掃描完成
 */
export function resolveEscapedDollars(text: string): string {
  let result = ''
  let last = 0
  for (const code of codeBlockRanges(text)) {
    result += resolvePart(text.slice(last, code.start)) + text.slice(code.start, code.end)
    last = code.end
  }
  return result + resolvePart(text.slice(last))
}

/**
 * 純文字轉內容：$...$、\(...\) 成為行內公式；$$...$$、\[...\] 成為區塊公式（可跨行，之間有空行時不是公式）。
 * $ 後接空白或結尾 $ 後接數字不視為公式；\$ 為錢號，unescapeDollar 時先以 resolveEscapedDollars 處理再判斷。
 */
export function parseFormulaText(text: string, unescapeDollar = false): Segment[] {
  const source = unescapeDollar ? resolveEscapedDollars(text) : text
  const content: Segment[] = []
  let last = 0
  const addText = (to: number) => content.push({ type: 'text', text: source.slice(last, to).replaceAll('\\$', '$') })
  for (const token of scanText(source)) {
    addText(token.start)
    if (token.type === 'code') content.push({ type: 'text', text: source.slice(token.start, token.end) })
    else content.push(token.display ? { type: 'formula', latex: token.latex, display: true } : { type: 'formula', latex: token.latex })
    last = token.end
  }
  addText(source.length)
  return normalizeContent(content)
}

/** 文字中會轉為公式的原始碼範圍 [start, end) */
export function formulaRanges(text: string): [number, number][] {
  return scanText(text).flatMap(({ type, start, end }) => (type === 'formula' ? [[start, end]] : []))
}

/** 文字片段中的 $...$ 轉為公式（圖片不變） */
export function textToFormula(content: Segment[]): Segment[] {
  return normalizeContent(
    content.flatMap((segment) => (segment.type === 'text' ? parseFormulaText(segment.text) : [segment])),
  )
}

/** 公式轉為 $latex$（區塊公式為 $$latex$$）文字，其他文字原樣保留；用於程式碼區塊 */
export function formulaSource(content: Segment[]): Segment[] {
  return convertToText(content, false)
}

/**
 * 公式轉為 $latex$（區塊公式為 $$latex$$）文字，供編輯器以文字修改；
 * 原有文字會被誤判為公式時（或 escapeAll），文字中的 $ 改寫為 \$，轉回後仍是錢號
 */
export function formulaToText(content: Segment[], escapeAll = false): Segment[] {
  return convertToText(content, escapeAll || needsEscape(content))
}

/** 文字片段中的 $ 寫成 \$；程式碼區塊內不改寫，因為轉回時會原樣保留 */
function escapeDollars(content: Segment[], texts: (string | null)[]): (string | null)[] {
  const codes = codeBlockRanges(texts.map((text) => text ?? '\uFFFC').join(''))
  let end = 0
  return texts.map((text, i) => {
    const start = end
    end += text?.length ?? 1
    if (text === null || content[i].type !== 'text') return text
    return text.replace(/\$/g, (dollar, at: number) =>
      codes.some((code) => start + at >= code.start && start + at < code.end) ? dollar : '\\$',
    )
  })
}

/**
 * 每個片段在編輯器中的文字（圖片為 null）。
 * 備註行中的多行區塊公式，換行後補上 `> `，讓每一行仍是備註行
 */
function sources(content: Segment[], escape: boolean): (string | null)[] {
  let lineStart = true
  let noteLine = false
  const texts = content.map((segment) => {
    if (segment.type === 'text') {
      segment.text.split('\n').forEach((part, i) => {
        if (i > 0) lineStart = true
        if (lineStart && part) {
          noteLine = isNoteText(part)
          lineStart = false
        }
      })
      return segment.text
    }
    if (lineStart) {
      noteLine = false
      lineStart = false
    }
    if (segment.type === 'image') return null
    if (!segment.display) return `$${segment.latex}$`
    return `$$${noteLine ? segment.latex.replaceAll('\n', '\n> ') : segment.latex}$$`
  })
  return escape ? escapeDollars(content, texts) : texts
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
  if (current?.type === 'text') {
    const text = texts[segment]!
    let at = 0
    for (let i = 0; i < Math.min(offset, current.text.length); i++) at += current.text[i] === '$' && text[at] === '\\' ? 2 : 1
    units += at
  } else if (current && offset > 0) units += size(segment)
  return units
}
