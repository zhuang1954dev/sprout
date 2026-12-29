import { describe, expect, it } from 'vitest'
import { deleteBracketPair, typeBracket } from './latexBrackets'
import type { TextEdit } from './latexInput'

/** 以 `‸` 標示游標（`|` 是公式的括號） */
function run(source: string, edit: (text: string, caret: number) => TextEdit | null): string | null {
  const caret = source.indexOf('‸')
  const text = source.replace('‸', '')
  const result = edit(text, caret)
  if (!result) return null
  const next = text.slice(0, result.from) + result.insert + text.slice(result.to)
  return `${next.slice(0, result.caret)}‸${next.slice(result.caret)}`
}
const type = (source: string, char: string) => run(source, (text, caret) => typeBracket(text, caret, caret, char))
const backspace = (source: string) => run(source, deleteBracketPair)

describe('補上結尾括號', () => {
  it('{ 補上 }', () => {
    expect(type('x^‸', '{')).toBe('x^{‸}')
    expect(type('a \\\\‸', '{')).toBe('a \\\\{‸}')
  })

  it('\\left 後的括號補上對應的 \\right', () => {
    expect(type('\\left‸', '(')).toBe('\\left( ‸ \\right)')
    expect(type('\\left‸', '[')).toBe('\\left[ ‸ \\right]')
    expect(type('\\left\\‸', '{')).toBe('\\left\\{ ‸ \\right\\}')
    expect(type('\\left‸', '|')).toBe('\\left| ‸ \\right|')
  })

  it('一般的 (、[、| 與跳脫的 \\{ 不補', () => {
    for (const char of ['(', '[', '|']) expect(type('f‸', char)).toBeNull()
    expect(type('\\‸', '{')).toBeNull()
  })

  it('有選取時取代選取的文字', () => {
    expect(typeBracket('abc', 1, 2, '{')).toEqual({ from: 1, to: 2, insert: '{}', caret: 2 })
  })
})

describe('跳過結尾括號', () => {
  it('下一個字是 } 時跳過', () => {
    expect(type('{a‸}', '}')).toBe('{a}‸')
  })

  it('還缺結尾括號時照原本輸入', () => {
    expect(type('\\frac{a{b‸}', '}')).toBeNull()
    expect(type('{a‸', '}')).toBeNull()
  })

  it('跳過 \\right 括號', () => {
    expect(type('\\left( a‸ \\right)', ')')).toBe('\\left( a \\right)‸')
    expect(type('\\left[ a‸ \\right]', ']')).toBe('\\left[ a \\right]‸')
    expect(type('\\left| a‸ \\right|', '|')).toBe('\\left| a \\right|‸')
    expect(type('\\left\\{ a‸ \\right\\}', '}')).toBe('\\left\\{ a \\right\\}‸')
  })

  it('自己打出 \\right) 或 \\} 時不重複', () => {
    expect(type('\\left( a\\right‸ \\right)', ')')).toBe('\\left( a \\right)‸')
    expect(type('\\left\\{ a\\‸ \\right\\}', '}')).toBe('\\left\\{ a \\right\\}‸')
    expect(type('\\left\\{ a\\right\\‸ \\right\\}', '}')).toBe('\\left\\{ a \\right\\}‸')
  })

  it('裡面有還沒結束的一般括號時照原本輸入', () => {
    expect(type('\\left( f(x‸ \\right)', ')')).toBeNull()
    expect(type('\\left( f(x)‸ \\right)', ')')).toBe('\\left( f(x) \\right)‸')
    expect(type('\\left| |x‸ \\right|', '|')).toBeNull()
    expect(type('\\left| \\left| a \\right| b‸ \\right|', '|')).toBe('\\left| \\left| a \\right| b \\right|‸')
  })

  it('種類不同時照原本輸入', () => {
    expect(type('\\left( a‸ \\right)', ']')).toBeNull()
  })
})

describe('一起刪除', () => {
  it('中間沒有內容時兩邊一起刪', () => {
    expect(backspace('x^{‸}')).toBe('x^‸')
    expect(backspace('a\\left( ‸ \\right)b')).toBe('a‸b')
    expect(backspace('\\left\\{ ‸ \\right\\}')).toBe('‸')
  })

  it('有內容、跳脫或種類不同時照原本刪除', () => {
    expect(backspace('{a‸}')).toBeNull()
    expect(backspace('\\{‸}')).toBeNull()
    expect(backspace('\\left( ‸ \\right]')).toBeNull()
  })
})
