import { describe, expect, it } from 'vitest'
import { completeChangedUrls, completeItemUrls, completeUrls } from './completeUrls'
import type { Segment } from './model'
import { createFile, updateContent } from './operations'

const text = (value: string): Segment[] => [{ type: 'text', text: value }]
const completed = (value: string) => completeUrls(text(value))

describe('completeUrls', () => {
  it('看起來是網址、沒有開頭時補上 https://', () => {
    expect(completed('[說明](google.com)')).toEqual(text('[說明](https://google.com)'))
    expect(completed('[a](a.com/x?y=1#z) 和 **[b](localhost:3000)**')).toEqual(text('[a](https://a.com/x?y=1#z) 和 **[b](https://localhost:3000)**'))
  })

  it('已經有開頭的不變，並回傳原內容', () => {
    for (const url of ['http://a.com', 'https://a.com', 'mailto:me@a.com', 'canvas:c1#n1', 'ftp://a.com', 'javascript:alert(1)']) {
      const content = text(`[a](${url})`)
      expect(completeUrls(content)).toBe(content)
    }
  })

  it('不像網址的不變', () => {
    for (const value of ['[a]()', '[a](見下方)', '[a](me@a.com)', '[圖](images/1.png)', '[a](1.5)', 'google.com']) {
      expect(completed(value)).toEqual(text(value))
    }
  })

  it('網址裡的括號與空白改成編碼，大寫的開頭改成小寫', () => {
    expect(completed('[維基](https://en.wikipedia.org/wiki/Tree_(graph))。')).toEqual(text('[維基](https://en.wikipedia.org/wiki/Tree_%28graph%29)。'))
    expect(completed('[a](https://google.com/a b)')).toEqual(text('[a](https://google.com/a%20b)'))
    expect(completed('[a](Https://google.com) [b](MAILTO:me@a.com)')).toEqual(text('[a](https://google.com) [b](mailto:me@a.com)'))
    expect(completed('[a](google.com/a (b))')).toEqual(text('[a](https://google.com/a%20%28b%29)'))
  })

  it('括號沒有成對時，網址到第一個 ) 為止', () => {
    expect(completed('[a](https://a.com/x(1) 和 [b](https://b.com)')).toEqual(text('[a](https://a.com/x%281) 和 [b](https://b.com)'))
    expect(completed('([a](https://a.com/x(1) 說明)')).toEqual(text('([a](https://a.com/x%281) 說明)'))
  })

  it('沒有顯示文字時以網址為顯示文字', () => {
    expect(completed('看 [](https://google.com)')).toEqual(text('看 [https://google.com](https://google.com)'))
    expect(completed('[](google.com)')).toEqual(text('[https://google.com](https://google.com)'))
    expect(completed('[]()')).toEqual(text('[]()'))
  })

  it('連結後面接著相同的文字時，只修改連結裡的網址', () => {
    expect(completed('[官網](google.com)google.com')).toEqual(text('[官網](https://google.com)google.com'))
    expect(completed('[google.com](google.com)')).toEqual(text('[google.com](https://google.com)'))
  })

  it('跳脫的 [ 與有標題的寫法不變', () => {
    for (const value of ['\\[a](b.com)', '[a](https://a.com "標題")', '[a](https://)']) expect(completed(value)).toEqual(text(value))
  })

  it('程式碼與程式碼區塊裡的不變', () => {
    expect(completed('`[a](a.com)`')).toEqual(text('`[a](a.com)`'))
    expect(completed('```\n[a](a.com)\n```\n[b](b.com)')).toEqual(text('```\n[a](a.com)\n```\n[b](https://b.com)'))
  })

  it('公式與圖片前後的連結都補上', () => {
    const formula: Segment = { type: 'formula', latex: 'x' }
    expect(completeUrls([...text('[a](a.com)'), formula, ...text('[b](b.com)')])).toEqual([
      ...text('[a](https://a.com)'),
      formula,
      ...text('[b](https://b.com)'),
    ])
  })
})

describe('畫布', () => {
  const canvas = createFile('根').canvases[0]
  const target = { kind: 'node', id: canvas.rootId } as const

  it('節點的內容與備註都補上；不用補時回傳原畫布', () => {
    const edited = updateContent(canvas, canvas.rootId, text('[a](a.com)'))
    const noted = { ...edited, nodes: { [canvas.rootId]: { ...edited.nodes[canvas.rootId], note: text('[b](b.com)') } } }
    const next = completeItemUrls(noted, target)
    expect(next.nodes[canvas.rootId]).toMatchObject({ content: text('[a](https://a.com)'), note: text('[b](https://b.com)') })
    expect(completeItemUrls(next, target)).toBe(next)
  })

  it('只處理有修改的節點', () => {
    const edited = updateContent(canvas, canvas.rootId, text('[a](a.com)'))
    expect(completeChangedUrls(edited, edited)).toBe(edited)
    expect(completeChangedUrls(canvas, edited).nodes[canvas.rootId].content).toEqual(text('[a](https://a.com)'))
  })
})
