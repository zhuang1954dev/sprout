import { sameFolder } from '../core/folders'
import { sameFile } from '../core/mergeFile'
import type { Folder, MindFile } from '../core/model'
import type { ToolbarLayouts } from '../core/actionLayout'
import type { AnimationSettings } from '../core/animation'
import type { NoteTypeSettings } from '../core/noteTypes'
import type { Palette } from '../core/palette'
import type { ShortcutSettings } from '../core/shortcuts'
import type {
  Asset,
  FileSummary,
  FolderStorage,
  FolderSyncRecord,
  FolderSyncStorage,
  LastSession,
  LastSessionStorage,
  MindStorage,
  NoteTypeStorage,
  PaletteStorage,
  AnimationStorage,
  ShortcutSettingsStorage,
  SyncRecord,
  SyncStorage,
  ToolbarStorage,
} from './storage'

const DB_NAME = 'sprout'
const DB_VERSION = 4
const FILES = 'files'
const FOLDERS = 'folders'
const FOLDER_SYNC = 'folderSync'
const ASSETS = 'assets'
const SYNC = 'sync'
const PENDING_ASSETS = 'pendingAssets'
const BY_FILE = 'fileId'
const META = 'meta'
const LAST_SESSION = 'lastSession'
const SHORTCUTS = 'shortcuts'
const PALETTE = 'palette'
const NOTE_TYPES = 'noteTypes'
const ANIMATION = 'animation'
const TOOLBAR = 'toolbar'

function result<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

function completion(transaction: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve()
    transaction.onerror = () => reject(transaction.error)
    transaction.onabort = () => reject(transaction.error)
  })
}

function openDatabase(factory: IDBFactory, name: string): Promise<IDBDatabase> {
  const request = factory.open(name, DB_VERSION)
  request.onupgradeneeded = () => {
    const db = request.result
    const missing = (store: string) => !db.objectStoreNames.contains(store)
    if (missing(FILES)) db.createObjectStore(FILES, { keyPath: 'id' })
    if (missing(ASSETS)) db.createObjectStore(ASSETS, { keyPath: 'id' }).createIndex(BY_FILE, BY_FILE)
    if (missing(SYNC)) db.createObjectStore(SYNC, { keyPath: 'fileId' })
    if (missing(PENDING_ASSETS)) db.createObjectStore(PENDING_ASSETS)
    if (missing(META)) db.createObjectStore(META)
    if (missing(FOLDERS)) db.createObjectStore(FOLDERS, { keyPath: 'id' })
    if (missing(FOLDER_SYNC)) db.createObjectStore(FOLDER_SYNC, { keyPath: 'folderId' })
  }
  return result(request).then((db) => {
    db.onversionchange = () => db.close()
    return db
  })
}

/** 刪除整個本機快照（登出時清除該帳號的資料） */
export function deleteIndexedDbStorage(factory: IDBFactory, name: string): Promise<void> {
  return result(factory.deleteDatabase(name)).then(() => undefined)
}

/** 刪除檔案與它的圖片（含待上傳紀錄） */
function removeFile(t: IDBTransaction, id: string) {
  t.objectStore(FILES).delete(id)
  const assets = t.objectStore(ASSETS)
  const pending = t.objectStore(PENDING_ASSETS)
  assets.index(BY_FILE).getAllKeys(id).onsuccess = (e) => {
    for (const key of (e.target as IDBRequest<IDBValidKey[]>).result) {
      assets.delete(key)
      pending.delete(key)
    }
  }
}

export function createIndexedDbStorage(
  factory: IDBFactory = indexedDB,
  name: string = DB_NAME,
): MindStorage & FolderStorage & FolderSyncStorage & SyncStorage & LastSessionStorage & ShortcutSettingsStorage & PaletteStorage & NoteTypeStorage & AnimationStorage & ToolbarStorage {
  let database: Promise<IDBDatabase> | null = null
  const db = () => (database ??= openDatabase(factory, name))

  const read = async <T>(store: string, run: (s: IDBObjectStore) => IDBRequest<T>) => {
    const transaction = (await db()).transaction(store, 'readonly')
    return result(run(transaction.objectStore(store)))
  }

  /**
   * 讀取或寫入過的檔案的上次同步版本：存檔時不必先讀取就能寫入同步紀錄。
   * 離開頁面時不會再收到讀取的結果，先讀取再寫入的存檔會整個取消
   */
  const syncBases = new Map<string, MindFile | undefined>()

  const write = async (stores: string[], run: (t: IDBTransaction) => void) => {
    const transaction = (await db()).transaction(stores, 'readwrite')
    const done = completion(transaction)
    run(transaction)
    await done
  }

  return {
    async listFiles(): Promise<FileSummary[]> {
      const files = await read<MindFile[]>(FILES, (s) => s.getAll())
      return files
        .map(({ id, title, updatedAt, folderId, pinned }) => {
          const summary: FileSummary = { id, title, updatedAt }
          if (folderId !== undefined) summary.folderId = folderId
          if (pinned) summary.pinned = true
          return summary
        })
        .sort((a, b) => b.updatedAt - a.updatedAt)
    },
    async getFile(id) {
      const transaction = (await db()).transaction([FILES, SYNC], 'readonly')
      const [file, record] = await Promise.all([
        result<MindFile | undefined>(transaction.objectStore(FILES).get(id)),
        result<SyncRecord | undefined>(transaction.objectStore(SYNC).get(id)),
      ])
      if (!syncBases.has(id)) syncBases.set(id, record?.base)
      return file
    },
    saveFile: (file) =>
      write([FILES, SYNC], (t) => {
        t.objectStore(FILES).put(file)
        const sync = t.objectStore(SYNC)
        const save = () => sync.put({ fileId: file.id, base: syncBases.get(file.id), pending: true, deleted: false })
        if (syncBases.has(file.id)) {
          save()
          t.commit()
          return
        }
        sync.get(file.id).onsuccess = (e) => {
          if (!syncBases.has(file.id)) syncBases.set(file.id, (e.target as IDBRequest<SyncRecord | undefined>).result?.base)
          save()
        }
      }),
    deleteFile: (id) =>
      write([FILES, ASSETS, SYNC, PENDING_ASSETS], (t) => {
        removeFile(t, id)
        const sync = t.objectStore(SYNC)
        sync.get(id).onsuccess = (e) => {
          const record = (e.target as IDBRequest<SyncRecord | undefined>).result
          if (record?.base) sync.put({ ...record, pending: true, deleted: true })
          else sync.delete(id)
        }
      }),
    listFolders: () => read<Folder[]>(FOLDERS, (s) => s.getAll()),
    saveFolder: (folder) =>
      write([FOLDERS, FOLDER_SYNC], (t) => {
        t.objectStore(FOLDERS).put(folder)
        const sync = t.objectStore(FOLDER_SYNC)
        sync.get(folder.id).onsuccess = (e) => {
          const record = (e.target as IDBRequest<FolderSyncRecord | undefined>).result
          sync.put({ folderId: folder.id, base: record?.base, pending: true, deleted: false })
        }
      }),
    deleteFolder: (id) =>
      write([FOLDERS, FOLDER_SYNC], (t) => {
        t.objectStore(FOLDERS).delete(id)
        const sync = t.objectStore(FOLDER_SYNC)
        sync.get(id).onsuccess = (e) => {
          const record = (e.target as IDBRequest<FolderSyncRecord | undefined>).result
          if (record?.base) sync.put({ ...record, pending: true, deleted: true })
          else sync.delete(id)
        }
      }),
    listFolderSyncRecords: () => read<FolderSyncRecord[]>(FOLDER_SYNC, (s) => s.getAll()),
    markFolderSynced: (base) =>
      write([FOLDERS, FOLDER_SYNC], (t) => {
        t.objectStore(FOLDERS).get(base.id).onsuccess = (e) => {
          const folder = (e.target as IDBRequest<Folder | undefined>).result
          const pending = folder !== undefined && !sameFolder(folder, base)
          t.objectStore(FOLDER_SYNC).put({ folderId: base.id, base, pending, deleted: false })
        }
      }),
    forgetFolder: (id) =>
      write([FOLDERS, FOLDER_SYNC], (t) => {
        t.objectStore(FOLDERS).delete(id)
        t.objectStore(FOLDER_SYNC).delete(id)
      }),
    saveAsset: (asset) =>
      write([ASSETS, PENDING_ASSETS], (t) => {
        t.objectStore(ASSETS).put(asset)
        t.objectStore(PENDING_ASSETS).put(true, asset.id)
      }),
    getAsset: (id) => read<Asset | undefined>(ASSETS, (s) => s.get(id)),
    listSyncRecords: () => read<SyncRecord[]>(SYNC, (s) => s.getAll()),
    markSynced: (base) =>
      write([FILES, SYNC], (t) => {
        syncBases.set(base.id, base)
        t.objectStore(FILES).get(base.id).onsuccess = (e) => {
          const file = (e.target as IDBRequest<MindFile | undefined>).result
          const pending = file !== undefined && !sameFile(file, base)
          t.objectStore(SYNC).put({ fileId: base.id, base, pending, deleted: false })
        }
      }),
    forget: (id) =>
      write([FILES, ASSETS, SYNC, PENDING_ASSETS], (t) => {
        syncBases.set(id, undefined)
        removeFile(t, id)
        t.objectStore(SYNC).delete(id)
      }),
    saveSyncedAsset: (asset) => write([ASSETS], (t) => t.objectStore(ASSETS).put(asset)),
    listPendingAssets: async () => (await read<IDBValidKey[]>(PENDING_ASSETS, (s) => s.getAllKeys())) as string[],
    markAssetUploaded: (id) => write([PENDING_ASSETS], (t) => t.objectStore(PENDING_ASSETS).delete(id)),
    getLastSession: () => read<LastSession | undefined>(META, (s) => s.get(LAST_SESSION)),
    saveLastSession: (session) => write([META], (t) => t.objectStore(META).put(session, LAST_SESSION)),
    getShortcutSettings: () => read<ShortcutSettings | undefined>(META, (s) => s.get(SHORTCUTS)),
    saveShortcutSettings: (settings) => write([META], (t) => t.objectStore(META).put(settings, SHORTCUTS)),
    getPalette: () => read<Palette | undefined>(META, (s) => s.get(PALETTE)),
    savePalette: (palette) => write([META], (t) => t.objectStore(META).put(palette, PALETTE)),
    getAnimation: () => read<AnimationSettings | undefined>(META, (s) => s.get(ANIMATION)),
    saveAnimation: (settings) => write([META], (t) => t.objectStore(META).put(settings, ANIMATION)),
    getToolbar: () => read<ToolbarLayouts | undefined>(META, (s) => s.get(TOOLBAR)),
    saveToolbar: (layouts) => write([META], (t) => t.objectStore(META).put(layouts, TOOLBAR)),
    getNoteTypes: () => read<NoteTypeSettings | undefined>(META, (s) => s.get(NOTE_TYPES)),
    saveNoteTypes: (settings) => write([META], (t) => t.objectStore(META).put(settings, NOTE_TYPES)),
  }
}
