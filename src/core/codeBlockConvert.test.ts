import { describe, expect, it } from 'vitest'
import { insertCodeBlock } from './codeBlockConvert'
import type { Segment } from './model'

const t = (text: string): Segment[] => [{ type: 'text', text }]
const run = (value: string, start: number, end = start) => {
  const result = insertCodeBlock(t(value), start, end)
  return result && { text: result.content.map((s) => (s.type === 'text' ? s.text : '￼')).join(''), caret: result.caret }
}

describe('insertCodeBlock', () => {
  it('選取的行前後加上記號行，游標在最後一行行尾', () => {
    expect(run('a\nlet x\nlet y\nb', 3, 12)).toEqual({ text: 'a\n```\nlet x\nlet y\n```\nb', caret: 17 })
  })

  it('選取結束在下一行行首時不包含那一行', () => {
    expect(run('let x\nb', 0, 6)).toEqual({ text: '```\nlet x\n```\nb', caret: 9 })
  })

  it('備註行的記號行加上 >', () => {
    expect(run('a\n> x\n> y', 2, 9)).toEqual({ text: 'a\n> ```\n> x\n> y\n> ```', caret: 15 })
  })

  it('選取同時有一般行與備註行時不轉換', () => {
    expect(run('a\n> b', 0, 5)).toBeNull()
  })

  it('沒有選取時在空行插入空的程式碼區塊，游標在區塊內', () => {
    expect(run('a\n\nb', 2)).toEqual({ text: 'a\n```\n\n```\nb', caret: 6 })
  })

  it('游標前後有文字時分到上一行與下一行', () => {
    expect(run('前後', 1)).toEqual({ text: '前\n```\n\n```\n後', caret: 6 })
  })

  it('在備註行插入時每一行都是備註行', () => {
    expect(run('a\n> 備註', 6)).toEqual({ text: 'a\n> 備註\n> ```\n> \n> ```', caret: 15 })
    expect(run('a\n> ', 4)).toEqual({ text: 'a\n> ```\n> \n> ```', caret: 10 })
  })
})
