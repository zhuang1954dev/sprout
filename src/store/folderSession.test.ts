import { IDBFactory } from 'fake-indexeddb'
import { describe, expect, it } from 'vitest'
import { moveFileToFolder } from '../core/folders'
import { createFile } from '../core/operations'
import { createIndexedDbStorage } from '../storage/indexedDbStorage'
import { createEditorStore, currentFile } from './editorStore'
import { createFileSession, newFile } from './fileSession'
import { createFolderSession } from './folderSession'

function setup() {
  const storage = createIndexedDbStorage(new IDBFactory(), 'test')
  const store = createEditorStore(createFile('暫存'))
  const files = createFileSession(store, storage, { delay: 10 })
  let time = 1000
  const folders = createFolderSession(storage, files, () => ++time)
  return { storage, store, files, folders }
}

describe('folderSession', () => {
  it('新增、改名、設定顏色與釘選', async () => {
    const { folders } = setup()
    const folder = await folders.create()
    expect(folder.name).toBe('未命名資料夾')
    await folders.rename(folder.id, '工作')
    await folders.setColor(folder.id, '#ff0000')
    await folders.setPinned(folder.id, true)
    expect(await folders.list()).toEqual([expect.objectContaining({ name: '工作', color: '#ff0000', pinned: true })])
    await folders.setColor(folder.id, undefined)
    expect((await folders.list())[0].color).toBeUndefined()
  })

  it('只刪除資料夾：其中的檔案改為不放資料夾，更新時間不變', async () => {
    const { storage, files, folders } = setup()
    const folder = await folders.create()
    const inside = moveFileToFolder(newFile(100), folder.id, 200)
    await storage.saveFile(inside)
    await files.create()
    await folders.remove(folder.id, false)
    expect(await folders.list()).toEqual([])
    const kept = await storage.getFile(inside.id)
    expect(kept?.folderId).toBeUndefined()
    expect(kept?.updatedAt).toBe(100)
  })

  it('全部刪除：資料夾與其中的檔案（含目前開啟的檔案）一併刪除', async () => {
    const { storage, files, folders } = setup()
    const folder = await folders.create()
    const other = newFile(100)
    await storage.saveFile(other)
    const inside = moveFileToFolder(newFile(200), folder.id, 300)
    await storage.saveFile(inside)
    await files.open(inside.id)
    await folders.remove(folder.id, true)
    expect(await storage.getFile(inside.id)).toBeUndefined()
    expect(files.openFileId()).toBe('')
    expect((await storage.listFiles()).map((f) => f.id)).toEqual([other.id])
  })

  it('多個檔案一次移到資料夾與移出，更新時間不變；已在目標中的檔案不變', async () => {
    const { storage, files, folders } = setup()
    const folder = await folders.create()
    const a = newFile(100)
    const b = moveFileToFolder(newFile(200), folder.id, 300)
    await storage.saveFile(a)
    await storage.saveFile(b)
    await files.create()
    await folders.moveFiles([a.id, b.id], folder.id)
    expect(await storage.getFile(a.id)).toMatchObject({ folderId: folder.id, updatedAt: 100 })
    expect(await storage.getFile(b.id)).toEqual(b)
    await folders.moveFiles([a.id, b.id], undefined)
    expect((await storage.getFile(a.id))?.folderId).toBeUndefined()
    expect((await storage.getFile(b.id))?.updatedAt).toBe(200)
  })

  it('匯入資料夾：建立新資料夾，檔案放入並保留釘選，不開啟', async () => {
    const { storage, store, files, folders } = setup()
    await files.create()
    const openId = currentFile(store.getState()).id
    const a = newFile(100)
    const folder = await folders.importFolder('工作', '#00ff00', [{ file: a, pinned: true, assets: [] }])
    expect(folder).toMatchObject({ name: '工作', color: '#00ff00' })
    expect(await storage.getFile(a.id)).toMatchObject({ folderId: folder.id, pinned: true, updatedAt: 100 })
    expect(currentFile(store.getState()).id).toBe(openId)
  })

  it('釘選目前開啟的檔案：存檔後保留，更新時間不變', async () => {
    const { storage, store, files, folders } = setup()
    await files.create()
    const id = currentFile(store.getState()).id
    const updatedAt = currentFile(store.getState()).updatedAt
    await folders.setFilePinned(id, true)
    expect(await storage.getFile(id)).toMatchObject({ pinned: true, updatedAt })
    await folders.setFilePinned(id, false)
    expect((await storage.getFile(id))?.pinned).toBeUndefined()
  })
})
