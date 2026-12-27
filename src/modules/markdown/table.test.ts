import { describe, expect, it } from 'vitest'
import { findTables, parseMarkdown, parseTableCell, stringifyMarkdown } from './index'
import type { MarkdownOptions } from './index'

const enabled: MarkdownOptions = { table: true, strikethrough: true }

/** 區塊的簡短寫法：表格為 [對齊, 標題列, ...資料列] */
const parse = (text: string, options = enabled) =>
  parseMarkdown(text, options).blocks.map((block) => {
    if (block.type !== 'table') return 'content' in block ? block.content.source : block.type
    return [block.aligns.map((align) => align[0]).join(''), ...[block.header, ...block.rows].map((row) => row.map((cell) => cell.source))]
  })
const rewrite = (text: string, options = enabled) => stringifyMarkdown(parseMarkdown(text, options), options)

/** 去掉清單項目的縮排寬度，輸出時會重新決定 */
const withoutIndent = (document: unknown) => JSON.parse(JSON.stringify(document, (key, value) => (key === 'indent' ? undefined : value)))

/** 輸出再解析後結構不變 */
const expectStable = (text: string, options = enabled) => {
  const document = parseMarkdown(text, options)
  expect(withoutIndent(parseMarkdown(stringifyMarkdown(document, options), options))).toEqual(withoutIndent(document))
}

it('未啟用時表格與 ~~文字~~ 是一般文字', () => {
  const text = '| 甲 |\n|---|\n| ~~乙~~ |'
  expect(parseMarkdown(text).blocks).toMatchObject([{ type: 'paragraph', content: { inline: [{ type: 'text', text }] } }])
  expect(stringifyMarkdown(parseMarkdown(text))).toBe(`${text}\n`)
})

describe('刪除線', () => {
  it('輸出再解析後結構不變', () => {
    expect(parseMarkdown('甲 ~~乙~~', enabled).blocks).toMatchObject([
      { content: { inline: [{ type: 'text' }, { type: 'strikethrough', children: [{ text: '乙' }] }] } },
    ])
    expectStable('甲 ~~乙 **丙**~~')
  })
})

describe('表格', () => {
  it('標題列、分隔列、資料列；輸出統一加上外框', () => {
    expect(parse('甲 | 乙\n--- | ---\n1 | 2\n| 3 | 4 |')).toEqual([['ll', ['甲', '乙'], ['1', '2'], ['3', '4']]])
    expect(rewrite('甲 | 乙\n--- | ---\n1 | 2')).toBe('| 甲 | 乙 |\n| --- | --- |\n| 1 | 2 |\n')
  })

  it('各欄對齊', () => {
    const text = '| a | b | c | d |\n| --- | :---: | ---: | --- |\n'
    expect(parse('|a|b|c|d|\n|:-|:-:|-:|-|')).toEqual([['lcrl', ['a', 'b', 'c', 'd']]])
    expect(rewrite(text)).toBe(text)
  })

  it('儲存格較少時補空白，較多時保留在後面', () => {
    expect(parse('|a|b|\n|-|-|\n|1|\n|1|2|3|')).toEqual([['ll', ['a', 'b'], ['1', ''], ['1', '2', '3']]])
    expectStable('|a|b|\n|-|-|\n|1|\n|1|2|3|')
  })

  it('沒有分隔列、欄數不同時不是表格', () => {
    for (const text of ['a | b\n1 | 2', '|a|b|\n|-|', 'a\n---', '|a|\n|x|']) expect(parse(text)).toEqual([text])
  })

  it('前面的文字是另一段；沒有 | 的行或空行結束表格', () => {
    expect(parse('文字\n|a|\n|-|\n|1|\n後面')).toEqual(['文字', ['l', ['a'], ['1']], '後面'])
    expect(parse('|a|\n|-|\n\n|1|')).toEqual([['l', ['a']], '|1|'])
    expect(rewrite('文字\n|a|\n|-|\n後面')).toBe('文字\n\n| a |\n| --- |\n\n後面\n')
  })

  it('清單項目與引用中的表格', () => {
    const text = '- 甲\n\n  | a |\n  | --- |\n  | 1 |\n- | b |\n  | --- |\n\n> | c |\n> | --- |\n'
    expect(parseMarkdown(text, enabled).blocks).toMatchObject([
      { type: 'list', items: [{ children: [{ type: 'paragraph' }, { type: 'table' }] }, { children: [{ type: 'table' }] }] },
      { type: 'quote', children: [{ type: 'table' }] },
    ])
    expectStable(text)
  })

  it('儲存格的行內內容帶原文與解析結果；\\| 不切開，顯示為 |', () => {
    const [table] = parseMarkdown('| **a** | `b\\|c` | d\\|e |\n|-|-|-|', enabled).blocks
    expect(table).toMatchObject({
      header: [
        { source: '**a**', inline: [{ type: 'bold', children: [{ text: 'a' }] }] },
        { source: '`b\\|c`', inline: [{ type: 'code', text: 'b|c' }] },
        {
          source: 'd\\|e',
          inline: [
            { type: 'text', text: 'd', start: 0, end: 1 },
            { type: 'text', text: '|e', start: 2, end: 4 },
          ],
        },
      ],
    })
    expectStable('| **a** | `b\\|c` | d\\|e |\n|-|-|-|')
  })

  it('輸出時儲存格中的 | 加上跳脫', () => {
    const cell = (source: string) => ({ source, inline: [] })
    expect(stringifyMarkdown({ blocks: [{ type: 'table', aligns: ['left'], header: [cell('a|b\\|c')], rows: [] }] })).toBe(
      '| a\\|b\\|c |\n| --- |\n',
    )
  })

  it('啟用公式時，公式中的 | 不切開，文字中的 $ 加上跳脫', () => {
    const options = { ...enabled, formula: true }
    expect(parse('| $|x|$ | $5 |\n|-|-|', options)).toEqual([['ll', ['$|x|$', '$5']]])
    expect(rewrite('| $|x|$ | $5 |\n|-|-|', options)).toBe('| $|x|$ | \\$5 |\n| --- | --- |\n')
  })
})

it('隨機組合的 Markdown 輸出再解析後結構不變', () => {
  const parts = ['|', '|', '|-|\n', '|-|-|\n', '|a|b|\n', '\\', '~~', '- ', '> ', '# ', '```', 'a', ' ', '\n', '\n\n', '  ']
  let seed = 1
  const next = () => (seed = (seed * 48271) % 2147483647)
  for (let i = 0; i < 5000; i++) {
    expectStable(Array.from({ length: 1 + (next() % 16) }, () => parts[next() % parts.length]).join(''))
  }
})

describe('findTables', () => {
  const show = (text: string, options?: MarkdownOptions) =>
    findTables(text, options).map(({ start, end, aligns, header, rows }) => ({
      text: text.slice(start, end),
      aligns,
      rows: [header, ...rows].map((row) => row.map((cell) => text.slice(cell.start, cell.end))),
    }))

  it('表格的範圍、對齊與各儲存格的內容', () => {
    expect(show('前\n| 甲 | 乙 |\n|---|:-:|\n| 1 \\| 2 |\n|a|b|c|\n後\nd|e\n-|-')).toEqual([
      {
        text: '| 甲 | 乙 |\n|---|:-:|\n| 1 \\| 2 |\n|a|b|c|',
        aligns: ['left', 'center'],
        rows: [['甲', '乙'], ['1 \\| 2', ''], ['a', 'b', 'c']],
      },
      { text: 'd|e\n-|-', aligns: ['left', 'left'], rows: [['d', 'e']] },
    ])
  })

  it('cellStart 包含前面的空白；空白與補上的儲存格也有位置', () => {
    const [{ rows }] = findTables('|a|b|c|\n|-|-|-|\n|  x | |')
    expect(rows).toEqual([
      [
        { start: 19, end: 20, cellStart: 17 },
        { start: 22, end: 22, cellStart: 22 },
        { start: 24, end: 24, cellStart: 24 },
      ],
    ])
  })

  it('啟用公式時，公式中的 | 不切開', () => {
    expect(show('|a|\n|-|\n|$|x|$|', { formula: true })[0].rows[1]).toEqual(['$|x|$'])
  })
})

describe('parseTableCell', () => {
  it('\\| 顯示為 |，位置對應原文', () => {
    expect(parseTableCell('x \\| **y**').inline).toEqual([
      { type: 'text', text: 'x ', start: 0, end: 2 },
      { type: 'text', text: '| ', start: 3, end: 5 },
      { type: 'bold', start: 5, end: 10, children: [{ type: 'text', text: 'y', start: 7, end: 8 }] },
    ])
  })
})
