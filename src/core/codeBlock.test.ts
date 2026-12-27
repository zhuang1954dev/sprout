import { describe, expect, it } from 'vitest'
import { codeBlockRanges } from './codeBlock'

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
