import { describe, expect, it } from 'vitest'
import { codeBlockRanges, insertsIntoCode, insideCode } from './codeBlock'

describe('codeBlockRanges', () => {
  it('記號行之間是程式碼區塊；沒有結尾時延續到最後', () => {
    const text = 'a\n```\nx\n```\nb\n~~~\ny'
    expect(codeBlockRanges(text)).toEqual([
      { start: 2, end: 11, fences: [[2, 5], [8, 11]] },
      { start: 14, end: 19, fences: [[14, 17]] },
    ])
  })

  it('備註行的記號去掉 > 再判斷，換成非備註行時結束', () => {
    const text = '> ```\n> x\ny'
    expect(codeBlockRanges(text)).toEqual([{ start: 0, end: 9, fences: [[0, 5]] }])
  })
})

describe('判斷位置是否在程式碼區塊裡（#504）', () => {
  const text = 'a\n```\nx\n```\nb'

  it('insertsIntoCode：區塊內為 true；區塊外與開頭記號前為 false', () => {
    expect(insertsIntoCode(text, 6, 6)).toBe(true)
    expect(insertsIntoCode(text, 7, 7)).toBe(true)
    expect(insertsIntoCode(text, 6, 7)).toBe(true)
    expect(insertsIntoCode(text, 1, 1)).toBe(false)
    expect(insertsIntoCode(text, 12, 12)).toBe(false)
    expect(insertsIntoCode('```\nx\n```', 0, 0)).toBe(false)
  })

  it('insertsIntoCode：選取範圍取代後不再是程式碼區塊時為 false', () => {
    expect(insertsIntoCode(text, 0, text.length)).toBe(false)
  })

  it('insertsIntoCode：備註中的程式碼區塊', () => {
    expect(insertsIntoCode('> ```\n> x\n> ```', 9, 9)).toBe(true)
  })

  it('insideCode：選取範圍都在同一個區塊裡才是 true', () => {
    expect(insideCode(text, 6, 7)).toBe(true)
    expect(insideCode(text, 2, 11)).toBe(true)
    expect(insideCode(text, 0, 7)).toBe(false)
    expect(insideCode(text, 6, 13)).toBe(false)
  })
})
