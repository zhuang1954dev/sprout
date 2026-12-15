import { describe, expect, it } from 'vitest'
import { inlineMarkers, parseInline, sanitizeContentStyles, sanitizeTextStyles } from './inlineMarks'

const show = (text: string) =>
  parseInline(text).map((leaf) => [leaf.text, leaf.marks.join('+'), leaf.link ?? ''].filter((x) => x !== '').join('|'))

describe('parseInline', () => {
  it('粗體、斜體、刪除線、程式碼', () => {
    expect(show('a **b** *c* ~~d~~ `e*f*`')).toEqual(['a ', 'b|bold', ' ', 'c|italic', ' ', 'd|strike', ' ', 'e*f*|code'])
  })

  it('巢狀與 ***粗斜體***', () => {
    expect(show('**a *b* c**')).toEqual(['a |bold', 'b|bold+italic', ' c|bold'])
    expect(show('***x***')).toEqual(['x|bold+italic'])
    expect(show('*a **b** c*')).toEqual(['a |italic', 'b|italic+bold', ' c|italic'])
  })

  it('連結只接受 http、https、mailto；連結文字可有格式', () => {
    expect(show('[**站**](https://a.tw/x) [信](mailto:a@b.c)')).toEqual([
      '站|bold|https://a.tw/x',
      ' ',
      '信|mailto:a@b.c',
    ])
    expect(show('[x](javascript:alert(1))')).toEqual(['[x](javascript:alert(1))'])
  })

  it('不成對、前後空白、跨行、跳脫都保留為文字', () => {
    expect(show('2 * 3 * 4')).toEqual(['2 * 3 * 4'])
    expect(show('**a\nb**')).toEqual(['**a\nb**'])
    expect(show('**未結束')).toEqual(['**未結束'])
    expect(show('\\*a\\*')).toEqual(['*a', '*'])
  })

  it('每段的 start 對應原始文字位置', () => {
    expect(parseInline('x **ab** \\*').map((leaf) => leaf.start)).toEqual([0, 4, 8, 10])
  })
})

describe('inlineMarkers', () => {
  it('列出記號字元範圍', () => {
    expect(inlineMarkers('**a** [b](https://c.d) \\*')).toEqual([
      [0, 2],
      [3, 5],
      [6, 7],
      [8, 22],
      [23, 24],
    ])
  })
})

describe('文字樣式標籤', () => {
  const red = '<span style="color:#e03131">'

  it('標籤內的文字套用文字色與字體大小，標籤本身不顯示', () => {
    expect(parseInline('甲<span style="color:#e03131;font-size:16px">重點</span>乙')).toEqual([
      { text: '甲', start: 0, marks: [] },
      { text: '重點', start: 44, marks: [], style: { color: '#e03131', fontSize: 16 } },
      { text: '乙', start: 53, marks: [] },
    ])
  })

  it('可以和其他行內格式並用，內層標籤的項目優先', () => {
    expect(parseInline(`**${red}重點</span>**`)).toEqual([{ text: '重點', start: 30, marks: ['bold'], style: { color: '#e03131' } }])
    const nested = parseInline('<span style="color:#e03131;font-size:20px">a<span style="color:#1971c2">b</span></span>')
    expect(nested.map((leaf) => leaf.style)).toEqual([
      { color: '#e03131', fontSize: 20 },
      { color: '#1971c2', fontSize: 20 },
    ])
  })

  it('沒有結束標籤、跨行或在行內程式碼中時為一般文字', () => {
    expect(parseInline(`${red}重點`).map((leaf) => leaf.text).join('')).toBe(`${red}重點`)
    expect(parseInline(`${red}重\n點</span>`).map((leaf) => leaf.text).join('')).toBe(`${red}重\n點</span>`)
    expect(parseInline(`\`${red}a</span>\``)).toEqual([{ text: `${red}a</span>`, start: 1, marks: ['code'] }])
  })

  it('不合法的項目不套用', () => {
    expect(parseInline('<span style="color:red;font-size:15px;background:#ffffff">a</span>')).toEqual([{ text: 'a', start: 58, marks: [] }])
  })

  it('標籤算是記號', () => {
    expect(inlineMarkers(`${red}a</span>`)).toEqual([
      [0, 28],
      [29, 36],
    ])
  })

  it('清理：只保留合法項目並整理順序，沒有合法項目時移除標籤、保留文字', () => {
    expect(sanitizeTextStyles('<span style="font-size: 16px; color: #E03131; background:#fff">a</span>')).toBe(
      '<span style="color:#E03131;font-size:16px">a</span>',
    )
    expect(sanitizeTextStyles('前<span style="background:#ffffff">a</span>後')).toBe('前a後')
    expect(sanitizeTextStyles('<span style="x">a<span style="color:rgba(1, 2, 3, 0.5)">b</span></span>')).toBe(
      'a<span style="color:rgba(1, 2, 3, 0.5)">b</span>',
    )
    const clean = `${red}a</span>`
    expect(sanitizeTextStyles(clean)).toBe(clean)
  })

  it('清理內容：只處理文字，沒有改變時回傳原內容', () => {
    const content = [
      { type: 'text' as const, text: '<span style="x">a</span>' },
      { type: 'formula' as const, latex: 'x' },
    ]
    expect(sanitizeContentStyles(content)).toEqual([{ type: 'text', text: 'a' }, content[1]])
    const clean = [{ type: 'text' as const, text: `${red}a</span>` }]
    expect(sanitizeContentStyles(clean)).toBe(clean)
  })
})
