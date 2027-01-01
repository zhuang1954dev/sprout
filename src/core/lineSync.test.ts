import { describe, expect, it } from 'vitest'
import { contentLines, documentNodeRanges, groupLines, lineAt, lineOfSegment, spanOf, yAt } from './lineSync'
import type { Segment } from './model'

const anchors = [
  { line: 0, top: 0, bottom: 20 },
  { line: 1, top: 20, bottom: 100 },
  { line: 3, top: 100, bottom: 120 },
]

describe('lineSync', () => {
  it('行與高度互相換算，超出頭尾時停在頭尾', () => {
    expect(yAt(anchors, 1)).toBe(20)
    expect(yAt(anchors, 2)).toBe(60)
    expect(lineAt(anchors, 60)).toBe(2)
    expect(yAt(anchors, 9)).toBe(100)
    expect(lineAt(anchors, -5)).toBe(0)
    expect(yAt([], 3)).toBe(0)
  })

  it('有畫出來的行取自己的範圍，沒有的行內插', () => {
    expect(spanOf(anchors, 1)).toEqual({ top: 20, bottom: 100 })
    expect(spanOf(anchors, 2)).toEqual({ top: 60, bottom: 100 })
  })

  it('公式中的換行也算行', () => {
    const content: Segment[] = [
      { type: 'text', text: '甲\n' },
      { type: 'formula', latex: '\na\n', display: true },
      { type: 'text', text: '\n乙' },
    ]
    expect(contentLines(content)).toEqual(['甲', '$$', 'a', '$$', '乙'])
    expect(lineOfSegment(content, 1, 0)).toBe(1)
    expect(lineOfSegment(content, 2, 1)).toBe(4)
  })

  it('分出節點文字與備註的行，略過空行', () => {
    expect(groupLines(['甲', '', '> 乙', '> ', '丙'])).toEqual({ body: [0, 4], note: [2] })
  })

  it('標題與清單項目各是一個節點，程式碼區塊中的不算', () => {
    expect(documentNodeRanges(['# 根', '內文', '## 子', '```', '# 不是', '```', '- 項目'])).toEqual([
      [0, 2],
      [2, 6],
      [6, 7],
    ])
  })
})
