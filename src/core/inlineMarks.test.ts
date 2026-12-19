import { describe, expect, it } from 'vitest'
import { inlineMarkers, parseInline } from './inlineMarks'

const show = (text: string) =>
  parseInline(text).map((leaf) => [leaf.text, leaf.marks.join('+'), leaf.link ?? ''].filter((x) => x !== '').join('|'))

describe('parseInline', () => {
  it('粗體、斜體、刪除線、程式碼', () => {
    expect(show('a **b** *c* ~~d~~ `e*f*`')).toEqual(['a ', 'b|bold', ' ', 'c|italic', ' ', 'd|strike', ' ', 'e*f*|code'])
  })

  it('巢狀與 ***粗斜體***', () => {
    expect(show('**a *b* c**')).toEqual(['a |bold', 'b|bold+italic', ' c|bold'])
    expect(show('***x***')).toEqual(['x|bold+italic'])
    expect(show('*a **b** c*')).toEqual(['a |italic', 'b|italic+bold', ' c|italic'])
  })

  it('連結只接受 http、https、mailto；連結文字可有格式', () => {
    expect(show('[**站**](https://a.tw/x) [信](mailto:a@b.c)')).toEqual([
      '站|bold|https://a.tw/x',
      ' ',
      '信|mailto:a@b.c',
    ])
    expect(show('[x](javascript:alert(1))')).toEqual(['[x](javascript:alert(1))'])
  })

  it('不成對、前後空白、跨行、跳脫都保留為文字', () => {
    expect(show('2 * 3 * 4')).toEqual(['2 * 3 * 4'])
    expect(show('**a\nb**')).toEqual(['**a\nb**'])
    expect(show('**未結束')).toEqual(['**未結束'])
    expect(show('\\*a\\*')).toEqual(['*a', '*'])
  })

  it('每段的 start 對應原始文字位置', () => {
    expect(parseInline('x **ab** \\*').map((leaf) => leaf.start)).toEqual([0, 4, 8, 10])
  })
})

describe('inlineMarkers', () => {
  it('列出記號字元範圍', () => {
    expect(inlineMarkers('**a** [b](https://c.d) \\*')).toEqual([
      [0, 2],
      [3, 5],
      [6, 7],
      [8, 22],
      [23, 24],
    ])
  })
})
