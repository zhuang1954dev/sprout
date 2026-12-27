import { describe, expect, it } from 'vitest'
import { followRootTitle, rootTitle } from './canvasTitle'
import { textContent } from './content'
import type { Segment } from './model'
import { addCanvas, createFile, renameCanvas, updateContent } from './operations'

const image: Segment = { type: 'image', assetId: 'a', width: 10, height: 10 } as Segment

describe('rootTitle', () => {
  it('取第一行並去掉格式記號', () => {
    expect(rootTitle(textContent('**專案**規劃\n2027 年'))).toBe('專案規劃')
    expect(rootTitle(textContent('[文件](https://a.b) ~~舊~~'))).toBe('文件 舊')
  })

  it('公式寫成 $latex$，其中的 * 不當成格式記號；圖片略過', () => {
    const content: Segment[] = [{ type: 'text', text: '**面積** ' }, { type: 'formula', latex: 'a*b*c' }, image, { type: 'text', text: ' 值' }]
    expect(rootTitle(content)).toBe('面積 $a*b*c$ 值')
  })

  it('第一行沒有文字也沒有公式時為空字串', () => {
    expect(rootTitle([])).toBe('')
    expect(rootTitle([image, { type: 'text', text: '\n說明' }])).toBe('')
  })

  it('去掉開頭的 # 與 - 記號；不是記號的保留', () => {
    expect(rootTitle(textContent('# 專案'))).toBe('專案')
    expect(rootTitle(textContent('###### **專案**規劃'))).toBe('專案規劃')
    expect(rootTitle(textContent('- 項目\n- 其他'))).toBe('項目')
    expect(rootTitle([{ type: 'text', text: '- ' }, { type: 'formula', latex: 'x^2' }])).toBe('$x^2$')
    expect(['#專案', '-5 度', '1. 甲', '\\# 專案'].map((text) => rootTitle(textContent(text)))).toEqual(['#專案', '-5 度', '1. 甲', '\\# 專案'])
  })

  it('表格取標題列各格的文字，以空白連接', () => {
    expect(rootTitle(textContent('| **項目** | 數量 |\n|---|---|\n| 蘋果 | 3 |'))).toBe('項目 數量')
    expect(rootTitle(textContent('| a\\|b | | c |\n|---|---|---|'))).toBe('a|b c')
    expect(rootTitle(textContent('甲 | 乙'))).toBe('甲 | 乙')
  })

  it('程式碼區塊取內容第一行，不解析格式記號', () => {
    expect(rootTitle(textContent('```js\nlet a = 1\nlet b\n```'))).toBe('let a = 1')
    expect(rootTitle(textContent('~~~\n  # **註解**\n~~~'))).toBe('# **註解**')
  })

  it('只有記號沒有內容時為空字串', () => {
    expect(['#', '- ', '```\n```', '|  |  |\n|---|---|'].map((text) => rootTitle(textContent(text)))).toEqual(['', '', '', ''])
  })
})

describe('followRootTitle', () => {
  const edit = (title: string, from: string, to: string) => {
    const base = createFile(from, 1)
    const file = renameCanvas(base, base.canvases[0].id, title, 2)
    const before = file.canvases[0]
    return followRootTitle(file, before, updateContent(before, before.rootId, textContent(to), 3)).title
  }

  it('預設名稱或與修改前的根節點相同時改名', () => {
    expect(edit('畫布 1', '中心主題', '專案')).toBe('專案')
    expect(edit('專案', '專案', '專案規劃')).toBe('專案規劃')
    expect(edit('畫布 1', '專案', '專案\n第二行')).toBe('專案')
  })

  it('手動改過的名稱不變；根節點沒有修改時不改名', () => {
    expect(edit('第一章', '專案', '專案規劃')).toBe('第一章')
    expect(edit('畫布 1', '專案', '專案')).toBe('畫布 1')
  })

  it('改回中心主題或清空時改回「畫布 N」，N 為未使用的最小正整數', () => {
    expect(edit('專案', '專案', '中心主題')).toBe('畫布 1')
    expect(edit('專案', '專案', '')).toBe('畫布 1')
    expect(edit('畫布 3', '專案', '')).toBe('畫布 3')
    const { file } = addCanvas(createFile('根', 1), '專案', 1)
    const second = renameCanvas(file, file.canvases[1].id, '專案', 2)
    const before = second.canvases[1]
    expect(followRootTitle(second, before, updateContent(before, before.rootId, [], 3)).title).toBe('畫布 2')
  })
})
