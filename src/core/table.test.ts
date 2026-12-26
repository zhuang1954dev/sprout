import { describe, expect, it } from 'vitest'
import type { Segment } from './model'
import type { ContentBlock, TableBlock, TableRow } from './table'
import { contentBlocks, parseCellInline } from './table'

const text = (value: string): Segment => ({ type: 'text', text: value })
const show = (segment: Segment) => (segment.type === 'text' ? segment.text : segment.type === 'formula' ? `$${segment.latex}$` : '[圖片]')
const row = ({ cells }: TableRow) => cells.map((cell) => cell.pieces.map((piece) => show(piece.segment)).join(''))
const inline = (block: ContentBlock) => (block.type === 'inline' ? block.pieces.map((piece) => show(piece.segment)).join('') : null)
const table = (content: Segment[]) => contentBlocks(content).find((block): block is TableBlock => block.type === 'table')

describe('contentBlocks', () => {
  it('標題列、分隔列、資料列成為表格', () => {
    const result = table([text('| 項目 | 數量 |\n|---|---|\n| 蘋果 | 3 |\n| 梨 | 5 |')])!
    expect(row(result.header)).toEqual(['項目', '數量'])
    expect(result.rows.map(row)).toEqual([['蘋果', '3'], ['梨', '5']])
  })

  it('外框的 | 可以省略；一欄的表格也可以', () => {
    expect(table([text('a | b\n--- | ---\nc | d')])!.rows.map(row)).toEqual([['c', 'd']])
    expect(table([text('| a |\n|---|\n| b |')])!.rows.map(row)).toEqual([['b']])
  })

  it('各欄對齊，沒有標示時靠左', () => {
    expect(table([text('|a|b|c|d|\n|---|:---|:---:|---:|')])!.aligns).toEqual(['left', 'left', 'center', 'right'])
  })

  it('儲存格較少時補空白，較多時捨去', () => {
    const result = table([text('|a|b|\n|---|---|\n|1|\n|1|2|3|\n| | 2 |')])!
    expect(result.rows.map(row)).toEqual([['1', ''], ['1', '2'], ['', '2']])
    expect(result.rows[1].extra).toHaveLength(1)
  })

  it('\\| 不切開儲存格', () => {
    expect(table([text('|a|b|\n|---|---|\n|x \\| y|z|')])!.rows.map(row)).toEqual([['x \\| y', 'z']])
  })

  it('沒有分隔列、欄數不同或分隔列不完整時不是表格', () => {
    for (const value of ['| a | b |', '| a | b |\n| c | d |', '| a | b |\n|---|', '| a | b |\n|---|x|', 'a\n---', '|---|---|']) {
      expect(contentBlocks([text(value)])).toEqual([{ type: 'inline', pieces: [{ segment: text(value), index: 0, offset: 0 }] }])
    }
  })

  it('表格前後的文字保留換行，沒有 | 的行結束表格', () => {
    const blocks = contentBlocks([text('前\n\n|a|\n|---|\n|b|\n後\n|c|\n|---|')])
    expect(blocks.map((block) => block.type)).toEqual(['inline', 'table', 'inline', 'table'])
    expect(inline(blocks[0])).toBe('前\n\n')
    expect(inline(blocks[2])).toBe('\n後\n')
  })

  it('儲存格中的公式、圖片保留，公式中的 | 不切開', () => {
    const image: Segment = { type: 'image', assetId: 'x', width: 40, height: 40 }
    const formula: Segment = { type: 'formula', latex: '|x|' }
    const content = [text('| 式 | 圖 |\n|---|---|\n| 值 '), formula, text(' | '), image, text(' |')]
    const [cells] = table(content)!.rows
    expect(row(cells)).toEqual(['值 $|x|$', '[圖片]'])
    expect(cells.cells[1].pieces[0]).toEqual({ segment: image, index: 3, offset: 0 })
  })

  it('每段內容記住在原始文字中的位置', () => {
    const value = '| 項目 | 數量 |\n|---|---|\n| 蘋果 | |'
    const [first] = table([text(value)])!.rows
    expect(first.cells[0].pieces[0].offset).toBe(value.indexOf('蘋果'))
    expect(first.cells[1].start.offset).toBe(value.length - 2)
  })

  it('沒有表格的內容維持原本的片段', () => {
    expect(contentBlocks([])).toEqual([])
    const content = [text('a\n'), { type: 'formula', latex: 'x' } as const]
    expect(contentBlocks(content)).toEqual([{ type: 'inline', pieces: content.map((segment, index) => ({ segment, index, offset: 0 })) }])
  })

  it('很長的行也能在短時間內解析', () => {
    const started = performance.now()
    contentBlocks([text(`|a|\n|${' '.repeat(100_000)}-x|\n${'|'.repeat(100_000)}`)])
    expect(performance.now() - started).toBeLessThan(1000)
  })
})

describe('parseCellInline', () => {
  it('\\| 顯示為 |，位置對應原始文字', () => {
    expect(parseCellInline('x \\| y')).toEqual([
      { text: 'x ', start: 0, marks: [] },
      { text: '| y', start: 3, marks: [] },
    ])
  })

  it('行內格式、程式碼與連結保留', () => {
    expect(parseCellInline('**a**`b\\|c`[d](https://e.f)').map((leaf) => [leaf.text, leaf.marks, leaf.link])).toEqual([
      ['a', ['bold'], undefined],
      ['b', ['code'], undefined],
      ['|c', ['code'], undefined],
      ['d', [], 'https://e.f'],
    ])
  })
})

describe('contentBlocks 程式碼區塊', () => {
  const text = (value: string): Segment[] => [{ type: 'text', text: value }]
  const words = (block: ContentBlock) =>
    block.type === 'table' ? 'table' : block.pieces.map(({ segment }) => (segment.type === 'text' ? segment.text : segment.type)).join('')

  it('記號行之間成為程式碼區塊，前後的換行不再多出空行', () => {
    const blocks = contentBlocks(text('前\n```js\nlet a = 1\n| x | y |\n```\n後'))
    expect(blocks.map((block) => [block.type, words(block)])).toEqual([
      ['inline', '前\n'],
      ['code', 'let a = 1\n| x | y |'],
      ['inline', '後'],
    ])
  })

  it('沒有結尾時延續到內容最後；區塊內不解析表格', () => {
    const blocks = contentBlocks(text('```\n| a | b |\n|---|---|'))
    expect(blocks.map((block) => [block.type, words(block)])).toEqual([['code', '| a | b |\n|---|---|']])
  })

  it('空的程式碼區塊', () => {
    expect(contentBlocks(text('```\n```')).map((block) => [block.type, words(block)])).toEqual([['code', '']])
  })

  it('區塊內的片段保留原本的編號與起點', () => {
    const [, code] = contentBlocks(text('a\n```\nxy\n```'))
    expect(code.type === 'code' && code.pieces).toEqual([{ segment: { type: 'text', text: 'xy' }, index: 0, offset: 6 }])
  })
})
