import { describe, expect, it } from 'vitest'
import type { MindFile, Segment } from '../core/model'
import { addCanvas, addChild, createFile, renameCanvas, replaceCanvas, updateContent } from '../core/operations'
import { canvasFileNames, linkedNodeIds, nodeLineOf, restoreCanvasLinks, toCanvasMarkdown, toMarkdownExport } from './markdownCanvases'
import { parseMarkdownDoc } from './markdownDoc'

const text = (value: string): Segment[] => [{ type: 'text', text: value }]

/** 畫布 1：根 → 連結節點；畫布 2：根 → 目標；兩張各有一張圖片 */
function sample() {
  let file: MindFile = addCanvas(createFile('一', 100), '二', 100).file
  const [first, second] = file.canvases
  const target = addChild(second, second.rootId, 100)
  const targetId = target.nodeId!
  file = replaceCanvas(
    file,
    updateContent(target.canvas, targetId, [...text('目標'), { type: 'image', assetId: 'b', width: 40, height: 20 }], 100),
  )
  const source = addChild(first, first.rootId, 100)
  const linkText = `[去目標](canvas:${second.id}#${targetId}) 與 [整張](canvas:${second.id}) 與 [已刪](canvas:gone)`
  file = replaceCanvas(
    file,
    updateContent(
      updateContent(source.canvas, source.nodeId!, text(linkText), 100),
      first.rootId,
      [{ type: 'image', assetId: 'a', width: 40, height: 20 }],
      100,
    ),
  )
  return { file, first, second, targetId }
}

describe('多畫布 Markdown 匯出', () => {
  it('每個畫布一個檔案，檔名為畫布名稱，同名時加編號', () => {
    const { file } = sample()
    expect([...canvasFileNames(file).values()]).toEqual(['畫布 1.md', '畫布 2.md'])
    const same = renameCanvas(file, file.canvases[1].id, '畫布 1', 200)
    expect([...canvasFileNames(same).values()]).toEqual(['畫布 1.md', '畫布 1 2.md'])
  })

  it('畫布連結轉為相對路徑，畫布已刪除的保留原樣', () => {
    const { file, targetId } = sample()
    const [first] = toMarkdownExport(file).docs
    expect(first.text).toContain(`[去目標](<畫布 2.md#${targetId}>)`)
    expect(first.text).toContain('[整張](<畫布 2.md>)')
    expect(first.text).toContain('[已刪](canvas:gone)')
  })

  it('被連結的節點加上 <a id> 錨點，其他節點不加', () => {
    const { file, targetId } = sample()
    expect(linkedNodeIds(file)).toEqual(new Set([targetId]))
    const [first, second] = toMarkdownExport(file).docs
    expect(second.text).toContain(`## 目標![圖片 40x20](images/2.png) <a id="${targetId}"></a>`)
    expect(first.text).not.toContain('<a id=')
  })

  it('所有畫布共用圖片清單，編號不重複', () => {
    const { file } = sample()
    expect(toMarkdownExport(file).images.map((image) => [image.assetId, image.path])).toEqual([
      ['a', 'images/1.png'],
      ['b', 'images/2.png'],
    ])
  })

  it('套用前還原畫布連結並移除錨點，轉回的節點內容含原本的連結', () => {
    const { file, second, targetId } = sample()
    const { docs, images } = toMarkdownExport(file)
    const restoredFirst = restoreCanvasLinks(docs[0].text, file)
    expect(restoredFirst).toContain(`[去目標](canvas:${second.id}#${targetId})`)
    expect(restoredFirst).toContain(`[整張](canvas:${second.id})`)
    expect(restoredFirst).toContain('![圖片 40x20](images/1.png)')
    const restoredSecond = restoreCanvasLinks(docs[1].text, file)
    expect(restoredSecond).not.toContain('<a id=')
    const tree = parseMarkdownDoc(restoredFirst, images)!
    expect(tree.children[0].content).toEqual(
      text(`[去目標](canvas:${second.id}#${targetId}) 與 [整張](canvas:${second.id}) 與 [已刪](canvas:gone)`),
    )
    expect(parseMarkdownDoc(restoredSecond, images)!.children[0].content[0]).toEqual({ type: 'text', text: '目標' })
  })

  it('不是畫布檔案的路徑不轉換', () => {
    const { file } = sample()
    expect(restoreCanvasLinks('[x](其他.md#a) [y](https://a.com)', file)).toBe('[x](其他.md#a) [y](https://a.com)')
  })
  it('單張畫布的 Markdown 與匯出的內容相同，圖片從 1 編號', () => {
    const { file, second } = sample()
    const canvas = file.canvases[1]
    const doc = toCanvasMarkdown(file, canvas)
    expect(doc.images.map((image) => [image.assetId, image.path])).toEqual([['b', 'images/1.png']])
    expect(doc.text).toBe(toMarkdownExport(file).docs[1].text.replace('images/2.png', 'images/1.png'))
    expect(canvas.id).toBe(second.id)
  })

  it('節點在第幾行，含上方節點的段落與備註', () => {
    const file = createFile('根', 100)
    let canvas = file.canvases[0]
    const a = addChild(canvas, canvas.rootId, 100)
    const first = a.nodeId!
    const b = addChild(updateContent(a.canvas, first, text('甲\n第二行\n\n第四行'), 100), canvas.rootId, 100)
    canvas = updateContent(b.canvas, b.nodeId!, text('乙'), 100)
    const lines = toCanvasMarkdown(file, canvas).text.split('\n')
    expect(nodeLineOf(file, canvas, canvas.rootId)).toBe(0)
    expect(lines[nodeLineOf(file, canvas, first)]).toBe('## 甲')
    expect(lines[nodeLineOf(file, canvas, b.nodeId!)]).toBe('## 乙')
    expect(nodeLineOf(file, canvas, '不存在')).toBe(-1)
  })
})
