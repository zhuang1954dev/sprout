import { describe, expect, it } from 'vitest'
import { parseInline, parseMarkdown } from './index'
import type { Inline, MarkdownOptions } from './index'

/** 片段的簡短寫法：文字只留內容，其他為 [種類, 內容] */
const brief = (node: Inline): unknown => {
  switch (node.type) {
    case 'text':
      return node.text
    case 'code':
      return ['code', node.text]
    case 'image':
      return ['image', node.path, node.alt]
    case 'link':
      return ['link', node.url, ...node.children.map(brief)]
    case 'formula':
      return node
    default:
      return [node.type, ...node.children.map(brief)]
  }
}
const parse = (text: string, options?: MarkdownOptions) => parseInline(text, options).inline.map(brief)

it('同時提供原文與解析結果', () => {
  const { source, inline } = parseInline('**重要** 事項')
  expect(source).toBe('**重要** 事項')
  expect(inline.map(brief)).toEqual([['bold', '重要'], ' 事項'])
})

describe('行內語法', () => {
  it('粗體、斜體、行內程式碼', () => {
    expect(parse('a **b** *c* `d*e*`')).toEqual(['a ', ['bold', 'b'], ' ', ['italic', 'c'], ' ', ['code', 'd*e*']])
  })

  it('巢狀與 ***粗斜體***', () => {
    expect(parse('**a *b* c**')).toEqual([['bold', 'a ', ['italic', 'b'], ' c']])
    expect(parse('***x***')).toEqual([['bold', ['italic', 'x']]])
  })

  it('連結輸出網址原文，不判斷是否安全；連結文字可以有格式', () => {
    expect(parse('[**站**](https://a.tw/x)')).toEqual([['link', 'https://a.tw/x', ['bold', '站']]])
    expect(parse('[x](javascript:alert)')).toEqual([['link', 'javascript:alert', 'x']])
    expect(parse('[架構](<畫布 2.md>)')).toEqual([['link', '畫布 2.md', '架構']])
  })

  it('網址是空的或含空白、沒有連結文字時是文字', () => {
    for (const text of ['[a]()', '[a](b c)', '[](b)', '[a] (b)']) expect(parse(text)).toEqual([text])
  })

  it('圖片；連結文字中可以有圖片', () => {
    expect(parse('甲![替代](a.png)')).toEqual(['甲', ['image', 'a.png', '替代']])
    expect(parse('[![圖](a.png)](https://a.tw)')).toEqual([['link', 'https://a.tw', ['image', 'a.png', '圖']]])
  })

  it('不成對、前後空白、跨行時保留為文字', () => {
    for (const text of ['2 * 3 * 4', '**a\nb**', '**未結束', '`a\nb`']) expect(parse(text)).toEqual([text])
  })

  it('刪除線預設關閉', () => {
    expect(parse('~~a~~')).toEqual(['~~a~~'])
    expect(parse('~~a~~', { strikethrough: true })).toEqual([['strikethrough', 'a']])
  })
})

it.each(['**a ', '*a ', '~~a ', '[a ', '![', '`'])('一行有大量沒有結尾的 %s 時不會花費過長時間', (part) => {
  const start = performance.now()
  parseInline(part.repeat(30_000), { strikethrough: true })
  expect(performance.now() - start).toBeLessThan(1000)
})

describe('在原文中的範圍', () => {
  const source = 'x **a[b](c)** `d` \\*e'
  const { inline } = parseInline(source)

  it('片段的範圍含記號', () => {
    expect(inline.map(({ start, end }) => source.slice(start, end))).toEqual(['x ', '**a[b](c)**', ' ', '`d`', ' ', '*e'])
  })

  it('巢狀片段的範圍也以整段原文計算', () => {
    const bold = inline[1]
    expect(bold.type === 'bold' && bold.children.map(({ start, end }) => source.slice(start, end))).toEqual(['a', '[b](c)'])
  })
})

it('標題、段落、清單項目的行內內容都帶原文與解析結果', () => {
  const content = { source: '**a**', inline: [{ type: 'bold', children: [{ type: 'text', text: 'a' }] }] }
  expect(parseMarkdown('# **a**\n**a**\n\n- **a**').blocks).toMatchObject([
    { type: 'heading', content },
    { type: 'paragraph', content },
    { type: 'list', items: [{ children: [{ type: 'paragraph', content }] }] },
  ])
  expect(parseMarkdown('~~a~~', { strikethrough: true }).blocks).toMatchObject([{ content: { inline: [{ type: 'strikethrough' }] } }])
})

describe('parseInline 選項', () => {
  it('image 為 false 時 ![ 是一般文字', () => {
    expect(parseInline('![甲](a)', { image: false }).inline).toEqual([
      { type: 'text', text: '!', start: 0, end: 1 },
      { type: 'link', url: 'a', start: 1, end: 7, children: [{ type: 'text', text: '甲', start: 2, end: 3 }] },
    ])
  })

  it('image 為 false 時公式可以包含 ![', () => {
    const [formula] = parseInline('$a![x](b)c$', { image: false, formula: true }).inline
    expect(formula).toMatchObject({ type: 'formula', latex: 'a![x](b)c' })
  })

  it('isLink 回傳 false 時整段是一般文字，其中的記號照常解析', () => {
    const targets: string[] = []
    const isLink = (target: string) => {
      targets.push(target)
      return false
    }
    expect(parseInline('[甲](<b c>) [乙](x*y) z*', { isLink }).inline.map((node) => node.type)).toEqual(['text', 'italic'])
    expect(targets).toEqual(['<b c>', 'x*y'])
  })
})
