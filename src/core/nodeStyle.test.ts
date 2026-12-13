import { describe, expect, it } from 'vitest'
import { mergeStyle, parseNodeWidth, parseNoteStyle, sanitizeStyle } from './nodeStyle'

describe('sanitizeStyle', () => {
  it('保留合法欄位', () => {
    const style = { background: '#FED7D7', color: '#1a202c', fontSize: 20, shape: 'ellipse' }
    expect(sanitizeStyle(style)).toEqual(style)
  })

  it('對齊只接受靠左、置中、靠右', () => {
    expect(sanitizeStyle({ align: 'right' })).toEqual({ align: 'right' })
    expect(sanitizeStyle({ align: 'justify' })).toEqual({})
  })

  it('捨棄含 CSS url() 或非 #rrggbb 的顏色', () => {
    expect(
      sanitizeStyle({ background: 'url(https://example.com/t)', color: 'red; background: url(x)' }),
    ).toEqual({})
    expect(sanitizeStyle({ background: '#fff', color: '#12345g' })).toEqual({})
  })

  it('接受 rgba()，捨棄超出範圍或格式不符的 rgba()', () => {
    expect(sanitizeStyle({ background: 'rgba(255, 0, 128, 0.5)', color: 'rgba(0,0,0,1)' })).toEqual({
      background: 'rgba(255, 0, 128, 0.5)',
      color: 'rgba(0,0,0,1)',
    })
    expect(sanitizeStyle({ background: 'rgba(256, 0, 0, 0.5)' })).toEqual({})
    expect(sanitizeStyle({ background: 'rgba(0, 0, 0, 1.5)' })).toEqual({})
    expect(sanitizeStyle({ background: 'rgba(0, 0, 0)' })).toEqual({})
    expect(sanitizeStyle({ background: 'rgba(0, 0, 0, 0.5) url(x)' })).toEqual({})
  })

  it('捨棄不合法的字級與形狀', () => {
    expect(sanitizeStyle({ fontSize: '20px', shape: 'star' })).toEqual({})
    expect(sanitizeStyle({ fontSize: Infinity })).toEqual({})
    expect(sanitizeStyle({ fontSize: 0 })).toEqual({})
  })

  it('字級只保留 12／14／16／20／24（#134）', () => {
    for (const fontSize of [12, 14, 16, 20, 24]) expect(sanitizeStyle({ fontSize })).toEqual({ fontSize })
    expect(sanitizeStyle({ fontSize: 99999 })).toEqual({})
    expect(sanitizeStyle({ fontSize: 15 })).toEqual({})
    expect(sanitizeStyle({ fontSize: 14.5 })).toEqual({})
  })

  it('捨棄未知欄位，非物件回傳空樣式', () => {
    expect(sanitizeStyle({ backgroundImage: 'url(x)', color: '#ffffff' })).toEqual({ color: '#ffffff' })
    expect(sanitizeStyle(null)).toEqual({})
    expect(sanitizeStyle('x')).toEqual({})
  })

  it('框線：保留合法的顏色、粗細、線型，不合法的改回預設', () => {
    const border = { borderColor: 'rgba(0, 0, 0, 0.5)', borderWidth: 0, borderStyle: 'dotted' }
    expect(sanitizeStyle(border)).toEqual(border)
    expect(sanitizeStyle({ borderColor: 'abc', borderWidth: 4, borderStyle: 'double' })).toEqual({})
    expect(sanitizeStyle({ borderWidth: '2' })).toEqual({})
  })
})

describe('mergeStyle', () => {
  it('合併修改，undefined 的項目移除；沒有變化時回傳原物件', () => {
    const style = { background: '#fff', fontSize: 14 }
    expect(mergeStyle(style, { fontSize: undefined, color: '#000' })).toEqual({ background: '#fff', color: '#000' })
    expect(mergeStyle(style, { fontSize: 14 })).toBe(style)
    expect(mergeStyle(style, { shape: undefined })).toBe(style)
  })
})

describe('parseNoteStyle', () => {
  it('只保留合法欄位，沒有欄位時為 undefined', () => {
    expect(parseNoteStyle({ background: '#ffffff', fontSize: 13 })).toEqual({ background: '#ffffff' })
    expect(parseNoteStyle({ fontSize: 13 })).toBeUndefined()
    expect(parseNoteStyle('x')).toBeUndefined()
  })
})

describe('parseNodeWidth', () => {
  it('1～4000 的數字取整數，其他為 undefined', () => {
    expect(parseNodeWidth(120.4)).toBe(120)
    expect(parseNodeWidth(4000)).toBe(4000)
    expect(parseNodeWidth(0)).toBeUndefined()
    expect(parseNodeWidth(4001)).toBeUndefined()
    expect(parseNodeWidth('120')).toBeUndefined()
    expect(parseNodeWidth(Number.POSITIVE_INFINITY)).toBeUndefined()
  })
})
