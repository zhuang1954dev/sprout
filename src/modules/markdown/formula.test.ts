import { describe, expect, it } from 'vitest'
import { findFormulas, parseInline, parseMarkdown, stringifyMarkdown } from './index'
import type { Inline, MarkdownOptions } from './index'

const brief = (node: Inline): unknown => {
  if (node.type === 'text') return node.text
  if (node.type === 'formula') return [node.display ? '$$' : '$', node.latex]
  if (node.type === 'image') return ['image', node.path]
  return [node.type, ...('children' in node ? node.children.map(brief) : [node.text])]
}
const parse = (text: string, options: MarkdownOptions = { formula: true }) => parseInline(text, options).inline.map(brief)
const rewrite = (text: string, options: MarkdownOptions = { formula: true }) => stringifyMarkdown(parseMarkdown(text, options), options)
const paragraph = (source: string) => ({ blocks: [{ type: 'paragraph' as const, content: { source, inline: [] } }] })

describe('未啟用', () => {
  it('$ 是一般文字', () => {
    expect(parse('$x$ 與 $$y$$', {})).toEqual(['$x$ 與 $$y$$'])
    expect(stringifyMarkdown(paragraph('$5'))).toBe('$5\n')
  })

  it('只啟用「把 \\$ 當成公式記號」時沒有作用', () => {
    expect(parseInline('\\$x\\$', { escapedDollarAsFormula: true }).source).toBe('\\$x\\$')
  })
})

describe('解析公式', () => {
  it('行內公式與區塊公式', () => {
    expect(parse('面積 $\\pi r^2$ 公分')).toEqual(['面積 ', ['$', '\\pi r^2'], ' 公分'])
    expect(parse('$$ x $$')).toEqual([['$$', ' x ']])
    expect(parse('\\( x \\)與\\[y\\]')).toEqual([['$', 'x'], '與', ['$$', 'y']])
  })

  it('錢號、前後空白、沒有結尾時是文字', () => {
    for (const text of ['$5 到 $6', '$ 5 元', 'a $x $', '$x', '$$ $$', '$a\nb$']) expect(parse(text)).toEqual([text])
    expect(parse('\\$5 與 $x$')).toEqual(['$5 與 ', ['$', 'x']])
  })

  it('區塊公式可以跨行，不跨過空行', () => {
    expect(parseMarkdown('$$\nA \\\\\nB\n$$', { formula: true }).blocks).toMatchObject([
      { type: 'paragraph', content: { inline: [{ type: 'formula', latex: '\nA \\\\\nB\n', display: true }] } },
    ])
    expect(parse('$$\nA\n\nB\n$$')).toEqual(['$$\nA\n\nB\n$$'])
  })

  it('公式中的記號不是其他語法；粗體與連結文字中可以有公式', () => {
    expect(parse('$a*b$ $c*d$')).toEqual([['$', 'a*b'], ' ', ['$', 'c*d']])
    expect(parse('**甲 $x$ 乙**')).toEqual([['bold', '甲 ', ['$', 'x'], ' 乙']])
    expect(parse('[$x$](https://a.tw)')).toEqual([['link', ['$', 'x']]])
  })

  it('公式不包含圖片', () => {
    expect(parse('$a![圖](a.png)b$ $x$')).toEqual(['$a', ['image', 'a.png'], 'b$ ', ['$', 'x']])
  })

  it('公式優先於行內程式碼', () => {
    expect(parse('`$x$`')).toEqual(['`', ['$', 'x'], '`'])
  })

  it('範圍含公式記號', () => {
    const { source, inline } = parseInline('甲 $x$ 乙', { formula: true })
    expect(inline.map(({ start, end }) => source.slice(start, end))).toEqual(['甲 ', '$x$', ' 乙'])
  })
})

describe('輸出公式', () => {
  it('文字中的 $ 寫成 \\$，公式與已跳脫的 \\$ 不變', () => {
    expect(stringifyMarkdown(paragraph('$x$ 與 $5 與 \\$6'), { formula: true })).toBe('$x$ 與 \\$5 與 \\$6\n')
  })

  it('標題、清單、引用中的 $ 也跳脫，程式碼區塊不變', () => {
    expect(rewrite('# $5\n\n- $6\n\n> $7\n> ```\n> $8\n> ```\n> $9\n\n```\n$10\n```')).toBe(
      '# \\$5\n\n- \\$6\n\n> \\$7\n> ```\n> $8\n> ```\n> \\$9\n\n```\n$10\n```\n',
    )
  })

  it('多行區塊公式輸出後不變', () => {
    const text = '# 甲\n$$\nA \\\\\nB\n$$\n> $$\n> C\n> $$\n'
    expect(rewrite(text)).toBe(text)
  })
})

describe('把 \\$ 當成公式記號', () => {
  const options = { formula: true, escapedDollarAsFormula: true }

  it('先換成 $ 再判斷', () => {
    expect(parse('\\$S=Y-C\\$', options)).toEqual([['$', 'S=Y-C']])
    expect(parse('\\$\\$ S=1 \\$\\$', options)).toEqual([['$$', ' S=1 ']])
    expect(parse('價格 \\$5 到 \\$10', options)).toEqual(['價格 $5 到 $10'])
  })

  it('程式碼區塊內不換，含引用中的程式碼區塊', () => {
    const text = '\\$a\\$\n```\n\\$b\\$\n```\n> ```\n> \\$c\\$\n\n\\$d\\$'
    expect(parseMarkdown(text, options).blocks).toMatchObject([
      { content: { source: '$a$' } },
      { type: 'code', text: '\\$b\\$\n' },
      { type: 'quote', children: [{ type: 'code', text: '\\$c\\$\n' }] },
      { content: { source: '$d$' } },
    ])
  })
})

describe('findFormulas', () => {
  it('公式在原文中的範圍', () => {
    expect(findFormulas('價 \\$5 $x$\n$$\na\n$$')).toEqual([
      { start: 6, end: 9, latex: 'x', display: false },
      { start: 10, end: 17, latex: '\na\n', display: true },
    ])
  })
})
