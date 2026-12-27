import { describe, expect, it } from 'vitest'
import { parseInline as parseModule } from '../modules/markdown'
import type { Inline } from '../modules/markdown'
import { parseInline, SAFE_LINK } from './inlineMarks'
import type { InlineLeaf, Mark } from './inlineMarks'

// 顯示端改用模組前（#483），行內解析有兩份實作；這裡比對兩邊的結果。
// 圖片只有模組會解析（Sprout 的圖片是獨立片段，不在文字中），不列入比對

const MARKS = { bold: 'bold', italic: 'italic', strikethrough: 'strike' } as const

/** 模組的結果轉成 parseInline 的格式；不安全的連結還原為文字（模組不判斷，由 Sprout 處理） */
function toLeaves(source: string, nodes: Inline[], marks: Mark[] = [], link?: string): InlineLeaf[] {
  const leaf = (start: number, end: number, extra: Mark[] = []): InlineLeaf => ({
    text: source.slice(start, end),
    start,
    marks: [...marks, ...extra],
    ...(link ? { link } : {}),
  })
  return nodes.flatMap((node) => {
    switch (node.type) {
      case 'text':
        return [leaf(node.start, node.end)]
      case 'code':
        return [leaf(node.start + 1, node.end - 1, ['code'])]
      case 'link':
        if (SAFE_LINK.test(node.url)) return toLeaves(source, node.children, marks, node.url)
        return [
          leaf(node.start, node.start + 1),
          ...toLeaves(source, node.children, marks, link),
          leaf(node.children.at(-1)!.end, node.end),
        ]
      case 'bold':
      case 'italic':
      case 'strikethrough':
        return toLeaves(source, node.children, [...marks, MARKS[node.type]], link)
      default:
        throw new Error(`沒有列入比對的片段：${node.type}`)
    }
  })
}

/** 合併相鄰且格式相同的文字 */
function merge(leaves: InlineLeaf[]): InlineLeaf[] {
  const result: InlineLeaf[] = []
  for (const leaf of leaves) {
    const last = result.at(-1)
    const adjacent = last && last.start + last.text.length === leaf.start && last.link === leaf.link
    if (adjacent && !leaf.marks.includes('code') && last.marks.join() === leaf.marks.join()) last.text += leaf.text
    else result.push({ ...leaf })
  }
  return result
}

/** 兩邊結果不同的輸入 */
const mismatches = (inputs: string[]) =>
  inputs.flatMap((input) => {
    const core = merge(parseInline(input))
    const module = merge(toLeaves(input, parseModule(input, { strikethrough: true }).inline))
    return JSON.stringify(core) === JSON.stringify(module) ? [] : [{ input, core, module }]
  })

describe('parseInline 與 Markdown 模組的行內解析一致', () => {
  it.each([
    ['粗體', ['**a**', 'a **b** c', '** a**', '**a', '**a\nb**', '****']],
    ['斜體', ['*a*', '2 * 3 * 4', '*a **b*', '*a\\*b*']],
    ['刪除線', ['~~a~~', '~a~', '~~a', '\\~~a~~']],
    ['行內程式碼', ['`a*b*`', '``', '`a', '*a `b*` c*', '`a\\`']],
    ['連結', ['[a](https://a.tw)', '[信](mailto:a@b.c)', '[圖](canvas:x#y)', '[](https://a.tw)', '[a\\]b](https://a.tw)', '[a](https://a.tw/(b))']],
    ['不安全的連結', ['[x](javascript:alert(1))', '[**a**](images/1.md)', '[架構](<畫布 2.md>)']],
    ['巢狀組合', ['**a *b* c**', '***x***', '*a **b** c*', '~~**a** `b`~~', '[**a** ~~b~~](https://a.tw)', '**[a](https://a.tw) b**', '[a [b](https://a.tw)']],
  ])('%s', (_, inputs) => {
    expect(mismatches(inputs)).toEqual([])
  })

  it('隨機組合的文字', () => {
    const parts = ['**', '*', '***', '~~', '`', '\\', '[', '](https://a.tw)', '](canvas:x)', '(', ')', '甲', 'b', ' ', '\n']
    let seed = 1
    const next = () => (seed = (seed * 48271) % 2147483647)
    const inputs = Array.from({ length: 20_000 }, () =>
      Array.from({ length: 1 + (next() % 16) }, () => parts[next() % parts.length]).join(''),
    )
    expect(mismatches(inputs).slice(0, 5)).toEqual([])
  })
})
