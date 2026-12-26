import { describe, expect, it } from 'vitest'
import { contentEquals, imageIndex, normalizeContent, plainText, removeSegment, resizeImage, textContent } from './content'
import type { Segment } from './model'

const formula: Segment = { type: 'formula', latex: 'x^2' }
const image: Segment = { type: 'image', assetId: 'img1', width: 100, height: 50 }

describe('content', () => {
  it('textContent 空字串為空內容', () => {
    expect(textContent('')).toEqual([])
    expect(textContent('a')).toEqual([{ type: 'text', text: 'a' }])
  })

  it('normalizeContent 合併相鄰文字並移除空文字', () => {
    expect(
      normalizeContent([
        { type: 'text', text: 'a' },
        { type: 'text', text: '' },
        { type: 'text', text: 'b' },
        formula,
        { type: 'text', text: '' },
        image,
        { type: 'text', text: 'c' },
      ]),
    ).toEqual([{ type: 'text', text: 'ab' }, formula, image, { type: 'text', text: 'c' }])
  })

  it('contentEquals 比較每個片段', () => {
    expect(contentEquals([formula, image], [{ ...formula }, { ...image }])).toBe(true)
    expect(contentEquals([formula], [{ type: 'formula', latex: 'y' }])).toBe(false)
    expect(contentEquals([image], [{ ...image, width: 80 }])).toBe(false)
    expect(contentEquals([formula], [formula, image])).toBe(false)
    expect(contentEquals([{ type: 'text', text: 'x^2' }], [formula])).toBe(false)
  })

  it('plainText 以 $ 表示公式、[圖片] 表示圖片', () => {
    expect(plainText([{ type: 'text', text: '面積 ' }, formula, image])).toBe('面積 $x^2$[圖片]')
  })
})

describe('圖片調整', () => {
  const content: Segment[] = [{ type: 'text', text: 'a' }, image, formula, { ...image, assetId: 'img2' }]

  it('imageIndex 找到第 n 張圖片的位置', () => {
    expect(imageIndex(content, 0)).toBe(1)
    expect(imageIndex(content, 1)).toBe(3)
    expect(imageIndex(content, 2)).toBe(-1)
  })

  it('resizeImage 調整寬度、高度維持比例', () => {
    expect(resizeImage(content, 3, 300)[3]).toEqual({ type: 'image', assetId: 'img2', width: 300, height: 150 })
    expect(content[3]).toEqual({ ...image, assetId: 'img2' })
  })

  it('resizeImage 寬度限制在 40～600px', () => {
    expect(resizeImage(content, 1, 10)[1]).toMatchObject({ width: 40, height: 20 })
    expect(resizeImage(content, 1, 900)[1]).toMatchObject({ width: 600, height: 300 })
  })

  it('resizeImage 不是圖片或寬度相同時不變', () => {
    expect(resizeImage(content, 0, 200)).toBe(content)
    expect(resizeImage(content, 1, 100)).toBe(content)
  })

  it('removeSegment 移除指定片段', () => {
    expect(removeSegment(content, 1)).toEqual([content[0], formula, content[3]])
  })
})

describe('區塊公式', () => {
  it('display 不同時內容不同；純文字寫成 $$...$$', async () => {
    const { contentEquals, plainText, isSegment } = await import('./content')
    expect(contentEquals([{ type: 'formula', latex: 'x', display: true }], [{ type: 'formula', latex: 'x' }])).toBe(false)
    expect(plainText([{ type: 'formula', latex: 'x', display: true }])).toBe('$$x$$')
    expect(isSegment({ type: 'formula', latex: 'x', display: true })).toBe(true)
    expect(isSegment({ type: 'formula', latex: 'x', display: 1 })).toBe(false)
  })
})
