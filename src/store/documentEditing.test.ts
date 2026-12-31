import { IDBFactory } from 'fake-indexeddb'
import { describe, expect, it } from 'vitest'
import { plainText } from '../core/content'
import { MAX_CANVAS_NODES } from '../core/nodeLimit'
import { relationsOf } from '../core/relations'
import { createFile } from '../core/operations'
import { toCanvasMarkdown } from '../export/markdownCanvases'
import { parseMarkdownDoc } from '../export/markdownDoc'
import { createIndexedDbStorage } from '../storage/indexedDbStorage'
import { getAvailableActions } from './availableActions'
import { replaceAll } from './documentTestUtils'
import { createEditorStore, currentCanvas, currentFile, savedFile } from './editorStore'
import { createFileSession } from './fileSession'

function setup(text = '# 根\n\n## 甲\n\n### 甲一\n\n## 乙\n') {
  const store = createEditorStore(createFile('根'))
  replaceAll(store, parseMarkdownDoc(text, [])!)
  const canvas = () => currentCanvas(store.getState())
  const idOf = (name: string) => Object.values(canvas().nodes).find((node) => plainText(node.content) === name)?.id
  const type = (next: string) => {
    store.startDocument()
    return store.previewDocument(parseMarkdownDoc(next, [])!)
  }
  return { store, canvas, idOf, type }
}

describe('修改整張 Markdown', () => {
  it('結束後網址補上 https://，仍算一步；沒有修改的節點不變', () => {
    const { store, canvas, type } = setup('# 根\n\n## 甲\n\n## 乙\n')
    const steps = store.getState().history.past.length
    type('# 根\n\n## [甲](a.com)\n\n## 乙\n')
    store.commitDocument()
    expect(Object.values(canvas().nodes).map((node) => plainText(node.content))).toEqual(['根', '[甲](https://a.com)', '乙'])
    expect(store.getState().history.past).toHaveLength(steps + 1)
  })

  it('預覽時更新畫布但不存檔，結束後算一步', () => {
    const { store, idOf, type } = setup()
    const before = currentFile(store.getState())
    const steps = store.getState().history.past.length
    type('# 根\n\n## 甲\n\n### 甲一\n\n## 乙\n\n## 丙')
    const added = idOf('丙')
    type('# 根\n\n## 甲\n\n### 甲一\n\n## 乙\n\n## 丙\n\n## 丁')
    expect(idOf('丙')).toBe(added)
    expect(savedFile(store.getState())).toBe(before)
    store.commitDocument()
    expect(savedFile(store.getState())).toBe(currentFile(store.getState()))
    expect(store.getState().history.past).toHaveLength(steps + 1)
    store.undo()
    expect([idOf('丙'), idOf('丁')]).toEqual([undefined, undefined])
  })

  it('剪下一行再貼上，關聯線還在', () => {
    const { store, canvas, idOf, type } = setup()
    store.select(idOf('甲一')!)
    store.startConnecting()
    store.connectTo(idOf('乙')!)
    type('# 根\n\n## 甲\n\n## 乙\n')
    expect(Object.keys(relationsOf(canvas()))).toHaveLength(0)
    type('# 根\n\n## 甲\n\n### 甲一\n\n## 乙\n')
    store.commitDocument()
    expect(Object.keys(relationsOf(canvas()))).toHaveLength(1)
  })

  it('打到一半的標籤不會加入標籤清單', () => {
    const { store, type } = setup()
    type('# 根 #重\n')
    type('# 根 #重要\n')
    store.commitDocument()
    expect(Object.values(currentFile(store.getState()).tags ?? {}).map((tag) => tag.name)).toEqual(['重要'])
  })

  it('超過節點上限時維持上一次的結果', () => {
    const { canvas, type } = setup()
    type('# 根\n\n## 甲\n')
    expect(type(`# 根\n${'\n## 新\n'.repeat(MAX_CANVAS_NODES)}`)).toBe(false)
    expect(Object.keys(canvas().nodes)).toHaveLength(2)
  })

  it('改為操作心智圖時先存檔', () => {
    const { store, idOf, type } = setup()
    let settled = 0
    store.registerDocument({ settle: () => void settled++, move: () => false })
    type('# 根\n\n## 甲\n\n### 甲一\n\n## 乙\n\n## 丙')
    store.select(idOf('甲')!)
    expect(settled).toBe(1)
    expect(store.getState().document).toBeNull()
    expect(idOf('丙')).toBeDefined()
    store.select(idOf('乙')!)
    expect(settled).toBe(1)
  })

  it('上一步先退回文字，沒有文字可以退回時才退回修改前的操作', () => {
    const { store, idOf, type } = setup()
    let texts = 1
    store.registerDocument({ settle: () => undefined, move: () => texts-- > 0 })
    type('# 根\n\n## 甲\n')
    store.setDocumentHistory({ undo: true, redo: false })
    expect(getAvailableActions(store.getState()).undo).toBe(true)
    store.undo()
    expect(store.getState().document).not.toBeNull()
    store.undo()
    expect(store.getState().document).toBeNull()
    expect(idOf('甲一')).toBeDefined()
  })

  it('沒有改變時不新增紀錄', () => {
    const { store, type } = setup()
    const { history } = store.getState()
    type('# 根\n\n\n## 甲\n### 甲一\n## 乙')
    store.commitDocument()
    expect(store.getState().history).toEqual(history)
  })

  it('自動存檔不含預覽的結果；其他裝置的修改等結束後才套用；開啟其他檔案時先存檔', async () => {
    const storage = createIndexedDbStorage(new IDBFactory(), 'test')
    const store = createEditorStore(createFile('暫存'))
    const session = createFileSession(store, storage, { delay: 1 })
    await session.create()
    const id = session.openFileId()
    const titles = async () => Object.values((await storage.getFile(id))!.canvases[0].nodes).map((node) => plainText(node.content))
    store.startDocument()
    store.previewDocument(parseMarkdownDoc('# 根\n\n## 甲', [])!)
    await session.flush()
    expect(await titles()).toEqual(['中心主題'])
    let idle = false
    const waiting = session.whenIdle().then(() => void (idle = true))
    await Promise.resolve()
    expect(idle).toBe(false)
    await session.create()
    await waiting
    expect(await titles()).toEqual(['根', '甲'])
  })

  it('沒有改到的節點維持原樣，包含 Markdown 寫不出來的行首空白；有改到的也保留空行（#669、#676）', () => {
    const { store, canvas, idOf } = setup('# 根\n\n## 甲\n\n## 乙\n')
    const keep = { keepBlankLines: true }
    const id = idOf('甲')!
    store.updateContent(id, [{ type: 'text', text: ' 前端\n\n下段' }])
    const { text, images } = toCanvasMarkdown(currentFile(store.getState()), canvas())
    const source = parseMarkdownDoc(text, images, keep)!
    const edit = (next: string) => {
      store.startDocument()
      store.previewDocument(parseMarkdownDoc(next, images, keep)!, source)
      store.commitDocument()
    }
    const before = canvas().nodes[id]
    edit(text.replace('# 根\n', '# 根\n\n## 新的\n'))
    expect(idOf('新的')).toBeDefined()
    expect(canvas().nodes[id]).toEqual(before)
    store.undo()
    edit(text.replace('下段', '下段改'))
    expect(plainText(canvas().nodes[id].content)).toBe('前端\n\n下段改')
  })
})
