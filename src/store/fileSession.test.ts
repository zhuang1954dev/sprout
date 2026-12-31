import { IDBFactory } from 'fake-indexeddb'
import { describe, expect, it } from 'vitest'
import { textContent } from '../core/content'
import { createFile } from '../core/operations'
import { createIndexedDbStorage } from '../storage/indexedDbStorage'
import { createEditorStore, currentFile } from './editorStore'
import type { FileSessionOptions } from './fileSession'
import { createFileSession, NEW_FILE_TITLE, NEW_ROOT_TEXT, newFile } from './fileSession'

const DELAY = 20
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

function setup(onClose?: FileSessionOptions['onClose']) {
  const storage = createIndexedDbStorage(new IDBFactory(), 'test')
  const store = createEditorStore(createFile('暫存'))
  const session = createFileSession(store, storage, { delay: DELAY, onClose })
  const file = () => currentFile(store.getState())
  return { storage, store, session, file }
}

describe('fileSession', () => {
  it('建立時不開啟也不新增檔案，編輯暫存內容不會存檔', async () => {
    const { storage, store, session } = setup()
    const older = newFile(100)
    await storage.saveFile(older)
    expect(session.openFileId()).toBe('')
    store.addChild()
    await wait(DELAY * 3)
    await session.flush()
    expect((await storage.listFiles()).map((f) => f.id)).toEqual([older.id])
  })

  it('create 新增「未命名」檔案並開啟', async () => {
    const { storage, session, file } = setup()
    await session.create()
    expect(file().title).toBe(NEW_FILE_TITLE)
    expect(file().canvases[0].nodes[file().canvases[0].rootId].content).toEqual([{ type: 'text', text: NEW_ROOT_TEXT }])
    expect(session.openFileId()).toBe(file().id)
    expect((await storage.listFiles()).map((f) => f.id)).toEqual([file().id])
  })

  it('尚未開檔時 open 開啟指定檔案', async () => {
    const { storage, session, file } = setup()
    const saved = newFile(100)
    await storage.saveFile(saved)
    await session.open(saved.id)
    expect(file()).toEqual(saved)
    expect(session.openFileId()).toBe(saved.id)
  })

  it('編輯停止後延遲自動存檔', async () => {
    const { storage, store, session, file } = setup()
    await session.create()
    store.addChild()
    expect(await storage.getFile(file().id)).not.toEqual(file())
    await wait(DELAY * 3)
    expect(await storage.getFile(file().id)).toEqual(file())
  })

  it('flush 立即儲存', async () => {
    const { storage, store, session, file } = setup()
    await session.create()
    store.addChild()
    await session.flush()
    expect(await storage.getFile(file().id)).toEqual(file())
  })

  it('open 先存目前檔案，再開啟指定檔案並重設復原紀錄', async () => {
    const { storage, store, session, file } = setup()
    await session.create()
    const other = newFile(100)
    await storage.saveFile(other)
    const firstId = file().id
    store.addChild()
    const edited = file()
    await session.open(other.id)
    expect(file()).toEqual(other)
    expect(store.getState().history.past).toHaveLength(0)
    expect(await storage.getFile(firstId)).toEqual(edited)
  })

  it('create 新增檔案並開啟', async () => {
    const { storage, session, file } = setup()
    await session.create()
    const firstId = file().id
    await session.create()
    expect(file().id).not.toBe(firstId)
    expect(await storage.listFiles()).toHaveLength(2)
  })

  it('rename 目前檔案時更新畫面與儲存，且不新增復原紀錄', async () => {
    const { storage, store, session, file } = setup()
    await session.create()
    await session.rename(file().id, '專案')
    expect(file().title).toBe('專案')
    expect(store.getState().history.past).toHaveLength(0)
    expect((await storage.getFile(file().id))?.title).toBe('專案')
  })

  it('rename 其他檔案時只修改儲存', async () => {
    const { storage, session, file } = setup()
    await session.create()
    const other = newFile(100)
    await storage.saveFile(other)
    await session.rename(other.id, '其他')
    expect((await storage.getFile(other.id))?.title).toBe('其他')
    expect(file().title).toBe(NEW_FILE_TITLE)
  })

  it('remove 其他檔案時保留目前檔案', async () => {
    const { storage, session, file } = setup()
    await session.create()
    const other = newFile(100)
    await storage.saveFile(other)
    await session.remove(other.id)
    expect((await storage.listFiles()).map((f) => f.id)).toEqual([file().id])
  })

  it('remove 目前檔案時關閉檔案、不開啟其他檔案，且未存的變更不會寫回', async () => {
    const closed: [string, boolean][] = []
    const { storage, store, session, file } = setup(({ id }, elsewhere) => closed.push([id, elsewhere]))
    await session.create()
    const other = newFile(100)
    await storage.saveFile(other)
    const currentId = file().id
    store.addChild()
    await session.remove(currentId)
    store.addChild()
    await wait(DELAY * 3)
    expect(session.openFileId()).toBe('')
    expect(closed).toEqual([[currentId, false]])
    expect((await storage.listFiles()).map((f) => f.id)).toEqual([other.id])
    await session.open(other.id)
    expect(session.openFileId()).toBe(other.id)
  })

  it('其他裝置刪除目前檔案時關閉檔案；刪除其他檔案時不變', async () => {
    const closed: [string, boolean][] = []
    const { session, file } = setup(({ id }, elsewhere) => closed.push([id, elsewhere]))
    await session.create()
    const currentId = file().id
    await session.closeRemoved('其他檔案')
    expect(session.openFileId()).toBe(currentId)
    await session.closeRemoved(currentId)
    expect(session.openFileId()).toBe('')
    expect(closed).toEqual([[currentId, true]])
  })

  it('saveImage 存到目前檔案，刪除檔案時一併刪除', async () => {
    const { session, file } = setup()
    await session.create()
    const blob = new Blob(['png'], { type: 'image/png' })
    const id = await session.saveImage(blob)
    const loaded = await session.loadImage(id)
    expect(await loaded?.text()).toBe('png')
    await session.remove(file().id)
    expect(await session.loadImage(id)).toBeUndefined()
  })

  it('importFile 儲存圖片與檔案後開啟，並先存目前檔案', async () => {
    const { storage, store, session, file } = setup()
    await session.create()
    store.addChild()
    const before = file()
    const imported = { ...newFile(300), title: '匯入' }
    const blob = new Blob(['A'], { type: 'image/png' })
    await session.importFile(imported, [{ id: 'img', blob }])
    expect(await storage.getFile(before.id)).toEqual(before)
    expect(file()).toEqual(imported)
    expect(await storage.getFile(imported.id)).toEqual(imported)
    expect((await storage.getAsset('img'))?.fileId).toBe(imported.id)
    expect(await session.loadImage('img')).toBeDefined()
  })

  it('匯入期間繼續輸入的內容也存進原本的檔案，再切換（#637）', async () => {
    const { storage, store, session, file } = setup()
    await session.create()
    const { id, canvases } = file()
    const { rootId } = canvases[0]
    const type = (before: string, after: string) =>
      store.recordEdit({ kind: 'node', id: rootId }, textContent(after), {
        kind: 'insert',
        before: { content: textContent(before), selection: [before.length, before.length] },
        after: { content: textContent(after), selection: [after.length, after.length] },
      })
    store.startEditing(rootId)
    type(NEW_ROOT_TEXT, '第一段')
    store.saveEditing()
    const imported = newFile(300)
    const importing = session.importFile(imported, [{ id: 'img', blob: new Blob(['A']) }])
    type('第一段', '第一段第二段')
    await importing
    expect(file().id).toBe(imported.id)
    expect((await storage.getFile(id))?.canvases[0].nodes[rootId].content).toEqual(textContent('第一段第二段'))
  })

  it('編輯中切換檔案前呼叫 onLeave，讓編輯區先送出還沒記錄的輸入', async () => {
    const storage = createIndexedDbStorage(new IDBFactory(), 'test')
    const store = createEditorStore(createFile('暫存'))
    const left: string[] = []
    const session = createFileSession(store, storage, { delay: DELAY, onLeave: () => left.push(session.openFileId()) })
    await session.create()
    const first = session.openFileId()
    store.startEditing(store.getState().selectedId!)
    await session.importFile(newFile(300), [])
    expect(left).toContain(first)
  })
})
