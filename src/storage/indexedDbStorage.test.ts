import { DEFAULT_PALETTE } from '../core/palette'
import { IDBFactory, IDBObjectStore, IDBTransaction } from 'fake-indexeddb'
import { describe, expect, it, vi } from 'vitest'
import { addChild, createFile, replaceCanvas, updateContent } from '../core/operations'
import { createFolder, moveFileToFolder, setFilePinned } from '../core/folders'
import { createIndexedDbStorage } from './indexedDbStorage'

function setup() {
  const factory = new IDBFactory()
  return { factory, storage: createIndexedDbStorage(factory, 'test') }
}

function sampleFile(title: string, now: number) {
  const file = createFile(title, now)
  const [canvas] = file.canvases
  const { canvas: withChild, nodeId } = addChild(canvas, canvas.rootId, now)
  const edited = updateContent(
    withChild,
    nodeId!,
    [
      { type: 'text', text: '子節點' },
      { type: 'formula', latex: 'x^2' },
      { type: 'image', assetId: 'img1', width: 100, height: 50 },
    ],
    now,
  )
  return replaceCanvas(file, edited)
}

describe('IndexedDB storage', () => {
  it('儲存後讀回完整檔案', async () => {
    const { storage } = setup()
    const file = sampleFile('主題', 100)
    await storage.saveFile(file)
    expect(await storage.getFile(file.id)).toEqual(file)
  })

  it('讀取不存在的檔案回傳 undefined', async () => {
    const { storage } = setup()
    expect(await storage.getFile('missing')).toBeUndefined()
  })

  it('同一個 ID 再儲存會覆蓋', async () => {
    const { storage } = setup()
    const file = sampleFile('主題', 100)
    await storage.saveFile(file)
    const renamed = { ...file, title: '新標題', updatedAt: 200 }
    await storage.saveFile(renamed)
    expect(await storage.getFile(file.id)).toEqual(renamed)
    expect(await storage.listFiles()).toHaveLength(1)
  })

  it('列出檔案摘要，依更新時間由新到舊', async () => {
    const { storage } = setup()
    const older = sampleFile('舊', 100)
    const newer = sampleFile('新', 300)
    const middle = sampleFile('中', 200)
    for (const f of [older, newer, middle]) await storage.saveFile(f)
    expect(await storage.listFiles()).toEqual([
      { id: newer.id, title: '新', updatedAt: 300 },
      { id: middle.id, title: '中', updatedAt: 200 },
      { id: older.id, title: '舊', updatedAt: 100 },
    ])
  })

  it('圖片以 Blob 儲存並讀回', async () => {
    const { storage } = setup()
    const blob = new Blob(['image-bytes'], { type: 'image/png' })
    await storage.saveAsset({ id: 'img1', fileId: 'f1', blob, updatedAt: 100 })
    const asset = await storage.getAsset('img1')
    expect(asset).toMatchObject({ id: 'img1', fileId: 'f1', updatedAt: 100 })
    expect(asset!.blob.type).toBe('image/png')
    expect(await asset!.blob.text()).toBe('image-bytes')
  })

  it('刪除檔案時一併刪除它的圖片，其他檔案的圖片保留', async () => {
    const { storage } = setup()
    const a = sampleFile('A', 100)
    const b = sampleFile('B', 100)
    await storage.saveFile(a)
    await storage.saveFile(b)
    const blob = new Blob(['x'])
    await storage.saveAsset({ id: 'a1', fileId: a.id, blob, updatedAt: 1 })
    await storage.saveAsset({ id: 'a2', fileId: a.id, blob, updatedAt: 1 })
    await storage.saveAsset({ id: 'b1', fileId: b.id, blob, updatedAt: 1 })
    await storage.deleteFile(a.id)
    expect(await storage.getFile(a.id)).toBeUndefined()
    expect(await storage.getAsset('a1')).toBeUndefined()
    expect(await storage.getAsset('a2')).toBeUndefined()
    expect(await storage.getAsset('b1')).toBeDefined()
    expect(await storage.getFile(b.id)).toBeDefined()
  })

  it('重新開啟資料庫後資料仍在', async () => {
    const { factory, storage } = setup()
    const file = sampleFile('主題', 100)
    await storage.saveFile(file)
    const reopened = createIndexedDbStorage(factory, 'test')
    expect(await reopened.getFile(file.id)).toEqual(file)
  })
})

describe('同步紀錄', () => {
  it('存檔記為待上傳，記錄同步版本後不再待上傳；同步後又修改則再次待上傳', async () => {
    const { storage } = setup()
    const file = sampleFile('主題', 100)
    await storage.saveFile(file)
    expect(await storage.listSyncRecords()).toEqual([{ fileId: file.id, base: undefined, pending: true, deleted: false }])
    await storage.markSynced(file)
    expect(await storage.listSyncRecords()).toEqual([{ fileId: file.id, base: file, pending: false, deleted: false }])
    const edited = { ...file, title: '改', updatedAt: 200 }
    await storage.saveFile(edited)
    expect(await storage.listSyncRecords()).toEqual([{ fileId: file.id, base: file, pending: true, deleted: false }])
  })

  it('記錄的同步版本與本機不同時仍待上傳', async () => {
    const { storage } = setup()
    const file = sampleFile('主題', 100)
    await storage.saveFile({ ...file, title: '上傳中又修改', updatedAt: 200 })
    await storage.markSynced(file)
    expect((await storage.listSyncRecords())[0].pending).toBe(true)
  })

  it('刪除同步過的檔案留下待送出的刪除；沒同步過的直接移除紀錄', async () => {
    const { storage } = setup()
    const synced = sampleFile('同步過', 100)
    const local = sampleFile('只在本機', 100)
    await storage.saveFile(synced)
    await storage.markSynced(synced)
    await storage.saveFile(local)
    await storage.deleteFile(synced.id)
    await storage.deleteFile(local.id)
    expect(await storage.listSyncRecords()).toEqual([{ fileId: synced.id, base: synced, pending: true, deleted: true }])
    expect(await storage.getFile(synced.id)).toBeUndefined()
  })

  it('forget 移除檔案、圖片與同步紀錄', async () => {
    const { storage } = setup()
    const file = sampleFile('主題', 100)
    await storage.saveFile(file)
    await storage.saveAsset({ id: 'img1', fileId: file.id, blob: new Blob(['x']), updatedAt: 1 })
    await storage.forget(file.id)
    expect(await storage.getFile(file.id)).toBeUndefined()
    expect(await storage.getAsset('img1')).toBeUndefined()
    expect(await storage.listSyncRecords()).toEqual([])
    expect(await storage.listPendingAssets()).toEqual([])
  })

  it('圖片：存入記為待上傳，標記上傳後移除；從雲端下載的不記為待上傳', async () => {
    const { storage } = setup()
    const blob = new Blob(['x'])
    await storage.saveAsset({ id: 'a', fileId: 'f', blob, updatedAt: 1 })
    await storage.saveAsset({ id: 'b', fileId: 'f', blob, updatedAt: 1 })
    await storage.saveSyncedAsset({ id: 'c', fileId: 'f', blob, updatedAt: 1 })
    expect(await storage.listPendingAssets()).toEqual(['a', 'b'])
    await storage.markAssetUploaded('a')
    expect(await storage.listPendingAssets()).toEqual(['b'])
    expect(await storage.getAsset('c')).toBeDefined()
  })

  it('上次操作紀錄：沒有時回傳 undefined，寫入後讀回最後一次寫入的內容', async () => {
    const { storage } = setup()
    expect(await storage.getLastSession()).toBeUndefined()
    const first = { fileId: 'f1', canvasId: 'c1', selectedId: 'n1', center: { x: 10, y: -5 }, scale: 1.5 }
    const second = { fileId: 'f2', canvasId: 'c2', selectedId: null, center: { x: 0, y: 0 }, scale: 1 }
    await storage.saveLastSession(first)
    expect(await storage.getLastSession()).toEqual(first)
    await storage.saveLastSession(second)
    expect(await storage.getLastSession()).toEqual(second)
  })

  it('色票：沒有時回傳 undefined，寫入後讀回，不影響快捷鍵設定', async () => {
    const { storage } = setup()
    expect(await storage.getPalette()).toBeUndefined()
    const settings = { bindings: { addChild: ['Tab'] }, updatedAt: 10 }
    await storage.saveShortcutSettings(settings)
    const palette = { ...DEFAULT_PALETTE, light: ['#123456', ...DEFAULT_PALETTE.light.slice(1)], updatedAt: 20 }
    await storage.savePalette(palette)
    expect(await storage.getPalette()).toEqual(palette)
    expect(await storage.getShortcutSettings()).toEqual(settings)
  })

  it('備註類型設定：沒有時回傳 undefined，寫入後讀回，不影響色票', async () => {
    const { storage } = setup()
    expect(await storage.getNoteTypes()).toBeUndefined()
    const palette = { ...DEFAULT_PALETTE, updatedAt: 20 }
    await storage.savePalette(palette)
    const settings = { untyped: { expanded: true, style: {} }, types: [{ id: 't1', name: '說明', expanded: false, style: {} }], updatedAt: 30 }
    await storage.saveNoteTypes(settings)
    expect(await storage.getNoteTypes()).toEqual(settings)
    expect(await storage.getPalette()).toEqual(palette)
  })

  it('動畫設定：沒有時回傳 undefined，寫入後讀回，不影響色票', async () => {
    const { storage } = setup()
    expect(await storage.getAnimation()).toBeUndefined()
    const palette = { ...DEFAULT_PALETTE, updatedAt: 20 }
    await storage.savePalette(palette)
    const settings = { enabled: false, delayMs: 100, durationMs: 300, focusMove: 'center' as const, editScaleEnabled: true, editScalePercent: 120, editFocus: 'node' as const, editLock: 'stay' as const, autoNumber: { node: true, editPanel: false, note: true, relationLabel: true }, updatedAt: 40 }
    await storage.saveAnimation(settings)
    expect(await storage.getAnimation()).toEqual(settings)
    expect(await storage.getPalette()).toEqual(palette)
  })

  it('快捷鍵設定：沒有時回傳 undefined，寫入後讀回，不影響上次操作紀錄', async () => {
    const { storage } = setup()
    expect(await storage.getShortcutSettings()).toBeUndefined()
    const session = { fileId: 'f1', canvasId: 'c1', selectedId: null, center: { x: 0, y: 0 }, scale: 1 }
    await storage.saveLastSession(session)
    const settings = { bindings: { addChild: ['Tab', 'Mod+Enter'] }, updatedAt: 10 }
    await storage.saveShortcutSettings(settings)
    expect(await storage.getShortcutSettings()).toEqual(settings)
    expect(await storage.getLastSession()).toEqual(session)
  })

  it('既有的第 1 版資料庫升級後仍可讀取檔案與寫入上次操作紀錄', async () => {
    const factory = new IDBFactory()
    const v1 = factory.open('test', 1)
    v1.onupgradeneeded = () => {
      const db = v1.result
      db.createObjectStore('files', { keyPath: 'id' })
      db.createObjectStore('assets', { keyPath: 'id' }).createIndex('fileId', 'fileId')
      db.createObjectStore('sync', { keyPath: 'fileId' })
      db.createObjectStore('pendingAssets')
    }
    const file = sampleFile('主題', 100)
    await new Promise<void>((resolve) => {
      v1.onsuccess = () => {
        const t = v1.result.transaction('files', 'readwrite')
        t.objectStore('files').put(file)
        t.oncomplete = () => {
          v1.result.close()
          resolve()
        }
      }
    })
    const storage = createIndexedDbStorage(factory, 'test')
    expect(await storage.getFile(file.id)).toEqual(file)
    const session = { fileId: file.id, canvasId: 'c', selectedId: null, center: { x: 1, y: 2 }, scale: 1 }
    await storage.saveLastSession(session)
    expect(await storage.getLastSession()).toEqual(session)
  })

  it('資料夾：新增、更新、刪除，重新整理後仍在', async () => {
    const { factory, storage } = setup()
    const folder = createFolder(100, '工作')
    await storage.saveFolder(folder)
    await storage.saveFolder({ ...folder, color: '#ff0000', updatedAt: 200 })
    const reopened = createIndexedDbStorage(factory, 'test')
    expect(await reopened.listFolders()).toEqual([{ ...folder, color: '#ff0000', updatedAt: 200 }])
    await reopened.deleteFolder(folder.id)
    expect(await reopened.listFolders()).toEqual([])
  })

  it('檔案列表帶出所屬資料夾與釘選，更新時間不因移動或釘選改變', async () => {
    const { storage } = setup()
    const file = setFilePinned(moveFileToFolder(sampleFile('主題', 100), 'f1', 500), true, 600)
    await storage.saveFile(file)
    expect(await storage.listFiles()).toEqual([{ id: file.id, title: '主題', updatedAt: 100, folderId: 'f1', pinned: true }])
  })
})

describe('離開頁面時存檔（#644）', () => {
  /** 離開頁面後不會再收到讀取的結果，寫入必須在當下就全部送出 */
  const saveOnLeave = async (storage: ReturnType<typeof setup>['storage'], file: ReturnType<typeof sampleFile>) => {
    const get = vi.spyOn(IDBObjectStore.prototype, 'get')
    const commit = vi.spyOn(IDBTransaction.prototype, 'commit')
    await storage.saveFile(file)
    const calls = [get.mock.calls.length, commit.mock.calls.length]
    vi.restoreAllMocks()
    return calls
  }

  it('讀取過的檔案存檔時不必先讀取，並立即送出；同步紀錄的上次同步版本不變', async () => {
    const { factory, storage } = setup()
    const file = sampleFile('主題', 100)
    await storage.saveFile(file)
    await storage.markSynced(file)
    const reopened = createIndexedDbStorage(factory, 'test')
    await reopened.getFile(file.id)
    const edited = { ...file, title: '改名', updatedAt: 200 }
    expect(await saveOnLeave(reopened, edited)).toEqual([0, 1])
    expect(await reopened.getFile(file.id)).toEqual(edited)
    expect(await reopened.listSyncRecords()).toEqual([{ fileId: file.id, base: file, pending: true, deleted: false }])
  })

  it('存檔、上傳完成後再存檔時，使用最新的上次同步版本', async () => {
    const { storage } = setup()
    const file = sampleFile('主題', 100)
    await storage.saveFile(file)
    const synced = { ...file, updatedAt: 200 }
    await Promise.all([storage.markSynced(synced), storage.saveFile({ ...file, updatedAt: 300 })])
    expect(await storage.listSyncRecords()).toEqual([{ fileId: file.id, base: synced, pending: true, deleted: false }])
    await storage.forget(file.id)
    await storage.saveFile(file)
    expect(await storage.listSyncRecords()).toEqual([{ fileId: file.id, base: undefined, pending: true, deleted: false }])
  })
})
