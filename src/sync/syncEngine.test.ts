import { DEFAULT_TAG_COLOR } from '../core/tags'
import { IDBFactory } from 'fake-indexeddb'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { MindFile } from '../core/model'
import { addChild, replaceCanvas, updateContent } from '../core/operations'
import { addRelation, relationsOf } from '../core/relations'
import { createIndexedDbStorage } from '../storage/indexedDbStorage'
import type { Asset } from '../storage/storage'
import { createEditorStore, currentFile } from '../store/editorStore'
import { createFileSession, newFile } from '../store/fileSession'
import type { RemoteChange, RemoteStore } from './remote'
import { createSyncEngine, MAX_FILE_BYTES, type FirstSyncResult } from './syncEngine'

const DELAY = 10
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))
const text = (value: string) => [{ type: 'text' as const, text: value }]
const copy = <T,>(value: T): T => structuredClone(value)

/** 記憶體中的雲端；other* 模擬其他裝置的寫入 */
function fakeRemote() {
  const files = new Map<string, MindFile>()
  const assets = new Map<string, Asset>()
  const watchers = new Set<(changes: RemoteChange[]) => void>()
  let online = true
  /** normal：立即回傳全部檔案；silent：不回應；error：監聽失敗 */
  let watchMode: 'normal' | 'silent' | 'error' = 'normal'
  let watchCount = 0
  const emit = (changes: RemoteChange[]) => watchers.forEach((watch) => watch(copy(changes)))
  const check = () => {
    if (!online) throw new Error('offline')
  }
  const store: RemoteStore = {
    watchFiles(onChange, onError) {
      watchCount++
      if (watchMode === 'silent') return () => {}
      if (watchMode === 'error') {
        onError(new Error('watch failed'))
        return () => {}
      }
      watchers.add(onChange)
      onChange([...files.values()].map((file) => ({ type: 'saved', file: copy(file) })))
      return () => watchers.delete(onChange)
    },
    async updateFile(id, update) {
      check()
      const next = update(files.has(id) ? copy(files.get(id)!) : undefined)
      if (next) {
        files.set(id, copy(next))
        emit([{ type: 'saved', file: next }])
      }
      return next
    },
    async deleteFile(id) {
      check()
      files.delete(id)
      for (const [assetId, asset] of assets) if (asset.fileId === id) assets.delete(assetId)
      emit([{ type: 'deleted', id }])
    },
    async saveAsset(asset) {
      check()
      assets.set(asset.id, asset)
    },
    async getAsset(id) {
      check()
      return assets.get(id)
    },
  }
  return {
    files,
    assets,
    store,
    setOnline: (value: boolean) => {
      online = value
    },
    setWatchMode: (mode: typeof watchMode) => {
      watchMode = mode
    },
    watchCount: () => watchCount,
    otherSave(file: MindFile) {
      files.set(file.id, copy(file))
      if (online) emit([{ type: 'saved', file }])
    },
    otherDelete(id: string) {
      files.delete(id)
      if (online) emit([{ type: 'deleted', id }])
    },
  }
}

async function setup(remote = fakeRemote(), prepare?: (storage: ReturnType<typeof createIndexedDbStorage>) => Promise<void>) {
  const local = createIndexedDbStorage(new IDBFactory(), 'test')
  await prepare?.(local)
  const errors: unknown[] = []
  const tooLarge: string[][] = []
  const engine = createSyncEngine(local, remote.store, {
    onError: (error) => errors.push(error),
    onTooLarge: (titles) => tooLarge.push(titles),
  })
  const store = createEditorStore(newFile())
  const session = createFileSession(store, engine.storage, { delay: DELAY })
  await session.create()
  const stop = engine.connect(session)
  const settle = async () => {
    await session.flush()
    await wait(DELAY * 2)
    await engine.idle()
  }
  await settle()
  const file = () => currentFile(store.getState())
  return { remote, local, engine, store, session, stop, settle, file, errors, tooLarge }
}

/** 修改第一個畫布的根節點文字 */
const editRoot = (file: MindFile, value: string, now: number) => {
  const [canvas] = file.canvases
  return replaceCanvas(file, updateContent(canvas, canvas.rootId, text(value), now))
}

const label = (file: MindFile | undefined, id: string) => {
  const segment = file?.canvases[0].nodes[id]?.content[0]
  return segment?.type === 'text' ? segment.text : undefined
}

describe('syncEngine', () => {
  it('本機存檔後上傳到雲端，不再待上傳', async () => {
    const { remote, local, store, file, settle } = await setup()
    store.updateContent(file().canvases[0].rootId, text('改'))
    await settle()
    expect(label(remote.files.get(file().id), file().canvases[0].rootId)).toBe('改')
    expect((await local.listSyncRecords()).every((record) => !record.pending)).toBe(true)
  })

  it('其他裝置新增的檔案出現在本機', async () => {
    const { remote, local, settle } = await setup()
    const other = { ...newFile(100), title: '別台' }
    remote.otherSave(other)
    await settle()
    expect(await local.getFile(other.id)).toEqual(other)
    expect((await local.listSyncRecords()).find((r) => r.fileId === other.id)?.pending).toBe(false)
  })

  it('其他裝置修改目前開啟的檔案：畫面更新、保留選取，和修改的項目有關的步驟移除', async () => {
    const { remote, store, file, settle } = await setup()
    store.addChild()
    store.stopEditing()
    await settle()
    const child = store.getState().selectedId!
    remote.otherSave(editRoot(file(), '別台改', Date.now() + 1000))
    await settle()
    expect(label(file(), file().canvases[0].rootId)).toBe('別台改')
    expect(store.getState().history.past).toEqual([])
    expect(store.getState().selectedId).toBe(child)
  })

  /** 目前檔案的可復原與可重做步數 */
  const steps = (store: Awaited<ReturnType<typeof setup>>['store']) => {
    const { past, future } = store.getState().history
    return [past.length, future.length]
  }

  it('上一步同步後，其他步驟仍可以復原與重做', async () => {
    const { remote, store, file, settle } = await setup()
    const rootId = file().canvases[0].rootId
    for (const value of ['一', '二', '三']) {
      store.updateContent(rootId, text(value))
      await settle()
    }
    store.undo()
    await settle()
    expect([label(file(), rootId), label(remote.files.get(file().id), rootId)]).toEqual(['二', '二'])
    expect(steps(store)).toEqual([2, 1])
    store.undo()
    await settle()
    expect(label(remote.files.get(file().id), rootId)).toBe('一')
    store.redo()
    store.redo()
    await settle()
    expect(label(remote.files.get(file().id), rootId)).toBe('三')
  })

  /** 在根節點的編輯區輸入 value（換行與貼上等，每次各算一步） */
  const typeInRoot = (store: ReturnType<typeof createEditorStore>, before: string, value: string) => {
    const { rootId } = currentFile(store.getState()).canvases[0]
    const state = (content: string) => ({ content: text(content), selection: [content.length, content.length] as [number, number] })
    store.recordEdit({ kind: 'node', id: rootId }, text(value), { kind: 'other', before: state(before), after: state(value) })
  }

  it('編輯中的內容不上傳；結束編輯並同步後仍可逐步退回', async () => {
    const { remote, store, file, settle } = await setup()
    const rootId = file().canvases[0].rootId
    const cloud = () => label(remote.files.get(file().id), rootId)
    const initial = cloud()!
    store.startEditing(rootId)
    typeInRoot(store, initial, '一')
    typeInRoot(store, '一', '一二')
    await settle()
    expect(cloud()).toBe(initial)
    store.updateContentWithNote(rootId, text('一二'))
    await settle()
    expect(cloud()).toBe('一二')
    store.undo()
    await settle()
    expect(cloud()).toBe('一')
    store.undo()
    await settle()
    expect(cloud()).toBe(initial)
    expect(steps(store)).toEqual([0, 2])
  })

  it('編輯中收到其他裝置的修改：結束編輯後才合併，和修改無關的編輯步驟保留', async () => {
    const { remote, store, file, settle } = await setup()
    store.addChild()
    store.stopEditing()
    await settle()
    const rootId = file().canvases[0].rootId
    const child = store.getState().selectedId!
    const initial = label(file(), rootId)!
    store.startEditing(rootId)
    typeInRoot(store, initial, '一')
    const [canvas] = file().canvases
    remote.otherSave(replaceCanvas(file(), updateContent(canvas, child, text('別台'), Date.now() + 1000)))
    await wait(DELAY * 3)
    expect(label(file(), child)).not.toBe('別台')
    typeInRoot(store, '一', '一二')
    store.updateContentWithNote(rootId, text('一二'))
    await settle()
    expect([label(file(), rootId), label(file(), child)]).toEqual(['一二', '別台'])
    store.undo()
    expect([label(file(), rootId), label(file(), child)]).toEqual(['一', '別台'])
  })

  /** 雲端寫入後，等 release 才回傳結果（模擬上傳途中） */
  const holdUpload = (remote: ReturnType<typeof fakeRemote>) => {
    const { updateFile } = remote.store
    let release = () => {}
    const held = new Promise<void>((resolve) => {
      release = resolve
    })
    remote.store.updateFile = async (id, update) => {
      const written = await updateFile(id, update)
      await held
      return written
    }
    return () => {
      remote.store.updateFile = updateFile
      release()
    }
  }

  it('上傳途中按上一步不會被還原', async () => {
    const { remote, store, session, file, settle } = await setup()
    const rootId = file().canvases[0].rootId
    store.updateContent(rootId, text('一'))
    await settle()
    const release = holdUpload(remote)
    store.updateContent(rootId, text('二'))
    await session.flush()
    await wait(DELAY)
    store.undo()
    release()
    await settle()
    expect([label(file(), rootId), label(remote.files.get(file().id), rootId)]).toEqual(['一', '一'])
    expect(steps(store)).toEqual([1, 1])
  })

  it('上傳途中復原新增的節點，節點不會再出現', async () => {
    const { remote, store, session, file, settle } = await setup()
    const release = holdUpload(remote)
    store.addChild()
    store.stopEditing()
    await session.flush()
    await wait(DELAY)
    store.undo()
    release()
    await settle()
    expect(Object.keys(file().canvases[0].nodes)).toHaveLength(1)
    expect(Object.keys(remote.files.get(file().id)!.canvases[0].nodes)).toHaveLength(1)
    expect(steps(store)).toEqual([0, 1])
  })

  it('本機較晚的上一步，優先於其他裝置較早的修改', async () => {
    const { remote, store, file, settle, engine } = await setup()
    const rootId = file().canvases[0].rootId
    store.updateContent(rootId, text('一'))
    await settle()
    store.updateContent(rootId, text('二'))
    await settle()
    remote.setOnline(false)
    const other = editRoot(remote.files.get(file().id)!, '別台', Date.now())
    await wait(DELAY)
    store.undo()
    await settle()
    remote.otherSave(other)
    remote.setOnline(true)
    engine.push()
    await settle()
    expect([label(file(), rootId), label(remote.files.get(file().id), rootId)]).toEqual(['一', '一'])
  })

  it('其他裝置修改乙：甲、丙的步驟仍可退回，乙保留其他裝置的內容', async () => {
    const { remote, store, file, settle } = await setup()
    const rootId = file().canvases[0].rootId
    const ids = ['甲', '乙', '丙'].map((value) => {
      store.select(rootId)
      store.addChild()
      const id = store.getState().selectedId!
      store.updateContent(id, text(value))
      return id
    })
    ids.forEach((id, i) => store.updateContent(id, text(`改${i}`)))
    await settle()
    const [canvas] = file().canvases
    remote.otherSave(replaceCanvas(file(), updateContent(canvas, ids[1], text('別台'), Date.now() + 1000)))
    await settle()
    const labels = () => ids.map((id) => label(file(), id))
    expect(labels()).toEqual(['改0', '別台', '改2'])
    store.undo()
    expect(labels()).toEqual(['改0', '別台', '丙'])
    store.undo()
    expect(labels()).toEqual(['甲', '別台', '丙'])
    await settle()
    expect(ids.map((id) => label(remote.files.get(file().id), id))).toEqual(['甲', '別台', '丙'])
  })

  it('其他裝置在新增的節點底下加子節點：上一步不會刪除它們', async () => {
    const { remote, store, file, settle } = await setup()
    store.addChild()
    store.stopEditing()
    const child = store.getState().selectedId!
    await settle()
    const added = addChild(file().canvases[0], child, Date.now() + 1000)
    remote.otherSave(replaceCanvas(file(), added.canvas))
    await settle()
    store.undo()
    expect(Object.keys(file().canvases[0].nodes)).toEqual(expect.arrayContaining([child, added.nodeId!]))
  })

  it('編輯中收到其他裝置的修改，等編輯結束才套用', async () => {
    const { remote, store, file, settle, engine } = await setup()
    const rootId = file().canvases[0].rootId
    store.addChild()
    store.stopEditing()
    await settle()
    const child = store.getState().selectedId!
    store.startEditing(child)
    remote.otherSave(editRoot(file(), '別台改', Date.now() + 1000))
    await wait(DELAY * 3)
    expect(store.getState().editingId).toBe(child)
    store.updateContent(child, text('本機改'))
    store.stopEditing()
    await settle()
    await engine.idle()
    expect([label(file(), rootId), label(file(), child)]).toEqual(['別台改', '本機改'])
  })

  it('離線時兩邊改不同節點，恢復連線後合併並上傳，不會蓋掉其他裝置的修改', async () => {
    const { remote, store, file, settle, engine } = await setup()
    store.addChild()
    store.stopEditing()
    await settle()
    const child = store.getState().selectedId!
    remote.setOnline(false)
    store.updateContent(child, text('本機改'))
    await settle()
    remote.otherSave(editRoot(remote.files.get(file().id)!, '別台改', Date.now() + 1000))
    remote.setOnline(true)
    engine.push()
    await settle()
    const cloud = remote.files.get(file().id)
    expect([label(cloud, file().canvases[0].rootId), label(cloud, child)]).toEqual(['別台改', '本機改'])
    expect([label(file(), file().canvases[0].rootId), label(file(), child)]).toEqual(['別台改', '本機改'])
  })

  it('其他裝置刪除目前開啟的檔案：本機也刪除並關閉，不開啟其他檔案', async () => {
    const { remote, local, session, file, settle } = await setup()
    const first = file().id
    await session.create()
    await session.open(first)
    await settle()
    remote.otherDelete(first)
    await settle()
    expect(await local.getFile(first)).toBeUndefined()
    expect(session.openFileId()).toBe('')
  })

  it('本機刪除檔案，雲端也刪除', async () => {
    const { remote, local, session, file, settle } = await setup()
    const first = file().id
    await session.create()
    await settle()
    await session.remove(first)
    await settle()
    expect(remote.files.has(first)).toBe(false)
    expect(await local.listSyncRecords()).toHaveLength(1)
  })

  it('其他裝置刪除檔案時本機有離線修改：刪除優先', async () => {
    const { remote, local, session, store, file, settle, engine } = await setup()
    const first = file().id
    await session.create()
    await session.open(first)
    await settle()
    remote.setOnline(false)
    store.updateContent(file().canvases[0].rootId, text('離線改'))
    await settle()
    remote.otherDelete(first)
    remote.setOnline(true)
    engine.push()
    await settle()
    expect(remote.files.has(first)).toBe(false)
    expect(await local.getFile(first)).toBeUndefined()
  })

  it('連線時：同步過但雲端已沒有的檔案刪除，沒同步過的檔案上傳', async () => {
    const synced = { ...newFile(100), title: '雲端已刪' }
    const fresh = { ...newFile(200), title: '只在本機' }
    const { remote, local } = await setup(fakeRemote(), async (storage) => {
      await storage.saveFile(synced)
      await storage.markSynced(synced)
      await storage.saveFile(fresh)
    })
    expect(await local.getFile(synced.id)).toBeUndefined()
    expect(remote.files.get(fresh.id)?.title).toBe('只在本機')
  })

  it('舊版格式（沒有畫布）的雲端檔案不讀取', async () => {
    const { remote, local, settle } = await setup()
    const old = { id: 'old', title: '舊版', rootId: 'r', nodes: {}, layout: 'mindmap', createdAt: 1, updatedAt: 1 }
    remote.otherSave(old as unknown as MindFile)
    await settle()
    expect(await local.getFile('old')).toBeUndefined()
  })

  it('雲端檔案的節點樣式只保留合法值', async () => {
    const { remote, local, settle } = await setup()
    const other = newFile(100)
    const [canvas] = other.canvases
    canvas.nodes[canvas.rootId].style = { background: 'url(https://example.com/t)', color: '#112233' } as never
    remote.otherSave(other)
    await settle()
    const saved = await local.getFile(other.id)
    expect(saved?.canvases[0].nodes[canvas.rootId].style).toEqual({ color: '#112233' })
  })

  it('雲端檔案的關聯線樣式只保留合法值；ID 為 __proto__ 的關聯線讓整份檔案不讀取', async () => {
    const { remote, local, settle } = await setup()
    const base = newFile(100)
    const [canvas] = base.canvases
    const child = addChild(canvas, canvas.rootId, 100)
    const linked = addRelation(child.canvas, canvas.rootId, child.nodeId!, 100)
    const relation = { ...relationsOf(linked.canvas)[linked.relationId!], style: { color: 'url(x)', arrow: 'both' } as never }
    const good: MindFile = { ...base, canvases: [{ ...linked.canvas, relations: { [relation.id]: relation } }] }
    remote.otherSave(good)
    await settle()
    const saved = await local.getFile(good.id)
    expect(relationsOf(saved!.canvases[0])[relation.id].style).toEqual({ arrow: 'both' })

    const bad = newFile(100)
    const badChild = addChild(bad.canvases[0], bad.canvases[0].rootId, 100)
    const proto = { ...relation, id: '__proto__', sourceId: bad.canvases[0].rootId, targetId: badChild.nodeId! }
    remote.otherSave({ ...bad, canvases: [{ ...badChild.canvas, relations: { ['__proto__']: proto } }] })
    await settle()
    expect(await local.getFile(bad.id)).toBeUndefined()
  })

  it('雲端檔案中不正確的標籤顏色改回預設；ID 為 __proto__ 的標籤讓整份檔案不讀取', async () => {
    const { remote, local, settle } = await setup()
    const good: MindFile = { ...newFile(100), tags: { t1: { id: 't1', name: '待辦', color: 'abc', updatedAt: 100 } } }
    remote.otherSave(good)
    await settle()
    expect((await local.getFile(good.id))?.tags?.t1).toEqual({ id: 't1', name: '待辦', color: DEFAULT_TAG_COLOR, updatedAt: 100 })

    const proto = { id: '__proto__', name: '壞', color: '#e53e3e', updatedAt: 100 }
    const bad: MindFile = { ...newFile(100), tags: { ['__proto__']: proto } }
    remote.otherSave(bad)
    await settle()
    expect(await local.getFile(bad.id)).toBeUndefined()
  })

  it('結構不符的雲端檔案不讀取', async () => {
    const { remote, local, settle } = await setup()
    const broken = { ...newFile(100), canvases: [{ id: 'c', title: '畫布', rootId: 'r', nodes: 'x' }] }
    remote.otherSave(broken as unknown as MindFile)
    await settle()
    expect(await local.getFile(broken.id)).toBeUndefined()
  })

  it('圖片寬高不是數字的雲端檔案不讀取 (#35)', async () => {
    const { remote, local, settle } = await setup()
    const other = newFile(100)
    const [canvas] = other.canvases
    canvas.nodes[canvas.rootId].content = [
      { type: 'image', assetId: 'a', width: '1"><img src=x onerror=alert(1)>', height: 20 } as never,
    ]
    remote.otherSave(other)
    await settle()
    expect(await local.getFile(other.id)).toBeUndefined()
  })

  it('節點 ID 為 __proto__ 的雲端檔案不讀取 (#34)', async () => {
    const { remote, local, settle } = await setup()
    const file = newFile(100)
    const [canvas] = file.canvases
    const child = { ...canvas.nodes[canvas.rootId], id: '__proto__', parentId: canvas.rootId, children: [] }
    const root = { ...canvas.nodes[canvas.rootId], children: ['__proto__'] }
    // 計算屬性名稱才會建立名為 __proto__ 的自有屬性（與 JSON.parse 的結果相同）
    const other: MindFile = { ...file, canvases: [{ ...canvas, nodes: { [root.id]: root, ['__proto__']: child } }] }
    remote.otherSave(other)
    await settle()
    // 其他裝置再改一次檔名，觸發與本機版本合併
    remote.otherSave({ ...other, title: '改名', updatedAt: 200 })
    await settle()
    expect(await local.getFile(other.id)).toBeUndefined()
  })

  it.each([
    [1500, 1500],
    [1501, 0],
  ])('%i 層單線節點鏈的雲端檔案：每張畫布上限 1500 個節點，超過不讀取（#140、#150）', async (count, read) => {
    const { remote, local, settle } = await setup()
    const other = newFile(100)
    const [canvas] = other.canvases
    let parent = canvas.nodes[canvas.rootId]
    for (let i = 1; i < count; i++) {
      const child = { ...parent, id: `n${i}`, parentId: parent.id, children: [] }
      parent.children = [child.id]
      canvas.nodes[child.id] = child
      parent = child
    }
    remote.otherSave(other)
    await settle()
    expect(Object.keys((await local.getFile(other.id))?.canvases[0].nodes ?? {})).toHaveLength(read)
  })

  it('圖片：本機新增的上傳，本機沒有的向雲端取得', async () => {
    const { remote, session, settle } = await setup()
    const id = await session.saveImage(new Blob(['本機圖']))
    await settle()
    expect(await remote.assets.get(id)?.blob.text()).toBe('本機圖')
    remote.assets.set('cloud', { id: 'cloud', fileId: 'f', blob: new Blob(['雲端圖']), updatedAt: 1 })
    expect(await (await session.loadImage('cloud'))?.text()).toBe('雲端圖')
  })

  it('自己上傳的舊版本晚於新版本上傳才回傳時，畫面不退回', async () => {
    const remote = fakeRemote()
    const held: RemoteChange[][] = []
    let hold = false
    let deliver: (changes: RemoteChange[]) => void = () => {}
    const watchFiles = remote.store.watchFiles
    remote.store.watchFiles = (onChange, onError) => {
      deliver = onChange
      return watchFiles((changes) => (hold ? held.push(changes) : onChange(changes)), onError)
    }
    const { store, file, settle, engine } = await setup(remote)
    const rootId = file().canvases[0].rootId
    hold = true
    store.updateContent(rootId, text('一'))
    await settle()
    store.updateContent(rootId, text('二'))
    await settle()
    expect(label(remote.files.get(file().id), rootId)).toBe('二')
    const shown: (string | undefined)[] = []
    store.subscribe(() => shown.push(label(file(), rootId)))
    deliver(held[0])
    await engine.idle()
    expect(shown).not.toContain('一')
    expect(label(file(), rootId)).toBe('二')
  })

  it('新增節點後沒有重複上傳（雲端回傳的版本與本機相同）', async () => {
    const { remote, local, store, file, settle } = await setup()
    store.addChild()
    store.stopEditing()
    await settle()
    expect(Object.keys(remote.files.get(file().id)!.canvases[0].nodes)).toHaveLength(2)
    expect((await local.listSyncRecords()).every((record) => !record.pending)).toBe(true)
  })

  it('檔案太大時不上傳、保留待上傳並通知；變小後上傳並清除通知', async () => {
    const { remote, local, store, file, settle, tooLarge } = await setup()
    const rootId = file().canvases[0].rootId
    store.updateContent(rootId, text('x'.repeat(MAX_FILE_BYTES)))
    await settle()
    expect(label(remote.files.get(file().id), rootId)).not.toMatch(/^x+$/)
    expect(tooLarge.at(-1)).toEqual([file().title])
    expect((await local.listSyncRecords())[0].pending).toBe(true)
    store.updateContent(rootId, text('小'))
    await settle()
    expect(label(remote.files.get(file().id), rootId)).toBe('小')
    expect(tooLarge.at(-1)).toEqual([])
  })

  describe('首次同步結果', () => {
    afterEach(() => {
      vi.unstubAllGlobals()
    })

    /** 只建立本機與同步引擎，不開檔 */
    async function connectOnly(remote: ReturnType<typeof fakeRemote>, firstSyncTimeout = 1000) {
      const local = createIndexedDbStorage(new IDBFactory(), 'test')
      const errors: unknown[] = []
      const engine = createSyncEngine(local, remote.store, { onError: (e) => errors.push(e), firstSyncTimeout })
      const store = createEditorStore(newFile())
      const session = createFileSession(store, engine.storage, { delay: DELAY })
      const stop = engine.connect(session)
      return { local, engine, session, stop, errors, result: engine.firstSync() }
    }

    it('收到雲端清單並合併進本機後回傳 synced，尚未開檔也能同步', async () => {
      const remote = fakeRemote()
      const cloud = { ...newFile(100), title: '雲端' }
      remote.files.set(cloud.id, cloud)
      const { local, result } = await connectOnly(remote)
      expect(await result).toBe<FirstSyncResult>('synced')
      expect(await local.getFile(cloud.id)).toEqual(cloud)
    })

    it('連線時已離線：立即回傳 offline', async () => {
      vi.stubGlobal('navigator', { onLine: false })
      const remote = fakeRemote()
      remote.setWatchMode('silent')
      const { result } = await connectOnly(remote)
      expect(await result).toBe<FirstSyncResult>('offline')
    })

    it('監聽失敗：回傳 failed', async () => {
      const remote = fakeRemote()
      remote.setWatchMode('error')
      const { result, errors } = await connectOnly(remote)
      expect(await result).toBe<FirstSyncResult>('failed')
      expect(errors).toHaveLength(1)
    })

    it('超過等待上限：回傳 timeout', async () => {
      const remote = fakeRemote()
      remote.setWatchMode('silent')
      const { result } = await connectOnly(remote, 20)
      expect(await result).toBe<FirstSyncResult>('timeout')
    })

    it('監聽失敗後網路恢復：重新監聽並同步', async () => {
      const win = new EventTarget()
      vi.stubGlobal('window', win)
      const remote = fakeRemote()
      remote.setWatchMode('error')
      const { local, engine, result } = await connectOnly(remote)
      expect(await result).toBe<FirstSyncResult>('failed')
      const cloud = { ...newFile(100), title: '雲端' }
      remote.files.set(cloud.id, cloud)
      remote.setWatchMode('normal')
      win.dispatchEvent(new Event('online'))
      await engine.idle()
      expect(remote.watchCount()).toBe(2)
      expect(await local.getFile(cloud.id)).toEqual(cloud)
    })
  })
})
