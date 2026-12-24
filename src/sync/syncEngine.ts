import { sanitizeOrganization } from '../core/folders'
import { mergeFile, sameFile } from '../core/mergeFile'
import type { MindFile } from '../core/model'
import { fileWithinLimit } from '../core/nodeLimit'
import { sanitizeStyle } from '../core/nodeStyle'
import { relationsOf, sanitizeRelation } from '../core/relations'
import { sanitizeTags } from '../core/tags'
import { isMindFile } from '../export/jsonFile'
import type { MindStorage, SyncStorage } from '../storage/storage'
import type { RemoteChange, RemoteStore } from './remote'

/** 驗證雲端檔案結構與節點上限，並只保留合法的節點樣式、關聯線樣式、標籤顏色與所屬資料夾、釘選；不符時回傳 undefined */
const readRemoteFile = (value: unknown): MindFile | undefined =>
  isMindFile(value) && fileWithinLimit(value)
    ? sanitizeTags({
        ...sanitizeOrganization(value),
        canvases: value.canvases.map((canvas) => ({
          ...canvas,
          nodes: Object.fromEntries(
            Object.entries(canvas.nodes).map(([id, node]) => [id, { ...node, style: sanitizeStyle(node.style) }]),
          ),
          ...(canvas.relations && {
            relations: Object.fromEntries(Object.entries(relationsOf(canvas)).map(([id, r]) => [id, sanitizeRelation(r)])),
          }),
        })),
      })
    : undefined

/** 同步模組操作目前開啟檔案所需的介面（由 FileSession 提供） */
export interface SyncTarget {
  openFileId(): string
  flush(): Promise<void>
  whenIdle(): Promise<void>
  applyRemote(file: MindFile): void
  closeRemoved(id: string): Promise<void>
}

export interface SyncEngine {
  /** 給 FileSession 使用的本機快照：寫入後自動上傳，本機沒有的圖片向雲端取得 */
  storage: MindStorage
  /** 開始同步：監聽雲端、上傳待上傳項目、恢復連線時補送；回傳停止同步的函式 */
  connect(target: SyncTarget): () => void
  /** 上傳待上傳項目 */
  push(): void
  /** 等目前排入的同步工作都完成 */
  idle(): Promise<void>
  /** 目前連線的首次同步結果：收到雲端第一份清單並合併完成、連線時已離線、監聽失敗或逾時，先發生者為準 */
  firstSync(): Promise<FirstSyncResult>
}

export type FirstSyncResult = 'synced' | 'offline' | 'failed' | 'timeout'

/** 首次同步等待上限 */
export const FIRST_SYNC_TIMEOUT = 10_000

/** 雲端每筆資料上限約 1 MB，超過的檔案不上傳 */
export const MAX_FILE_BYTES = 1_000_000

const fileBytes = (file: MindFile) => new TextEncoder().encode(JSON.stringify(file)).length

interface Options {
  onError?: (error: unknown) => void
  /** 太大無法同步的檔案改變時通知（標題清單） */
  onTooLarge?: (titles: string[]) => void
  firstSyncTimeout?: number
}

export function createSyncEngine(
  local: MindStorage & SyncStorage,
  remote: RemoteStore,
  { onError = console.error, onTooLarge, firstSyncTimeout = FIRST_SYNC_TIMEOUT }: Options = {},
): SyncEngine {
  const tooLarge = new Map<string, string>()
  const markTooLarge = (file: MindFile, large: boolean) => {
    const had = tooLarge.get(file.id)
    if (large) tooLarge.set(file.id, file.title)
    else tooLarge.delete(file.id)
    if (had !== tooLarge.get(file.id)) onTooLarge?.([...tooLarge.values()])
  }
  let queue: Promise<void> = Promise.resolve()
  let target: SyncTarget | null = null
  let pushQueued = false
  /** 收到雲端第一份清單後才開始上傳 */
  let ready = false
  let firstSync: Promise<FirstSyncResult> = new Promise(() => {})

  /** 同步工作依序執行，避免上傳與合併互相覆蓋 */
  const run = (task: () => Promise<void>) => {
    queue = queue.then(task).catch(onError)
  }

  const recordOf = async (id: string) => (await local.listSyncRecords()).find((record) => record.fileId === id)

  /**
   * 把雲端版本合併進本機快照並記為上次同步版本；合併結果與雲端不同時回傳 true（需要再上傳）。
   * sent 為剛上傳的本機版本：以它為合併基準，上傳途中的修改（含上一步）才不會被還原
   */
  const absorb = async (incoming: MindFile, sent?: MindFile): Promise<boolean> => {
    const record = await recordOf(incoming.id)
    if (record?.deleted) return false
    // 雲端晚送達、比上次同步版本還舊的版本（自己先前上傳的）不合併，避免畫面退回
    if (record?.base && incoming.updatedAt < record.base.updatedAt) return false
    const isOpen = target?.openFileId() === incoming.id
    if (isOpen) {
      await target!.whenIdle()
      await target!.flush()
    }
    const current = await local.getFile(incoming.id)
    const merged = current ? mergeFile(sent ?? record?.base, current, incoming) : incoming
    if (!current || !sameFile(merged, current)) {
      await local.saveFile(merged)
      if (isOpen) target!.applyRemote(merged)
    }
    await local.markSynced(incoming)
    return !sameFile(merged, incoming)
  }

  const removeLocal = async (id: string) => {
    await local.forget(id)
    await target?.closeRemoved(id)
  }

  const pushFile = async (id: string) => {
    const record = await recordOf(id)
    if (!record?.pending) return
    if (record.deleted) {
      await remote.deleteFile(id)
      await local.forget(id)
      return
    }
    const file = await local.getFile(id)
    if (!file) return
    const large = fileBytes(file) > MAX_FILE_BYTES
    markTooLarge(file, large)
    if (large) return
    const written = await remote.updateFile(id, (server) => {
      if (!server) return record.base ? undefined : file
      const valid = readRemoteFile(server)
      return valid ? mergeFile(record.base, file, valid) : file
    })
    if (!written) await removeLocal(id)
    else if (await absorb(written, file)) push()
  }

  const push = () => {
    if (pushQueued || !ready) return
    pushQueued = true
    run(async () => {
      pushQueued = false
      for (const record of await local.listSyncRecords()) {
        try {
          await pushFile(record.fileId)
        } catch (error) {
          onError(error)
        }
      }
      for (const id of await local.listPendingAssets()) {
        try {
          const asset = await local.getAsset(id)
          if (asset) await remote.saveAsset(asset)
          await local.markAssetUploaded(id)
        } catch (error) {
          onError(error)
        }
      }
    })
  }

  /** 第一次收到雲端全部檔案：連線前同步過、但雲端已沒有的檔案視為已在其他裝置刪除 */
  const receiveInitial = async (changes: RemoteChange[], synced: string[]) => {
    const remoteIds = new Set(changes.flatMap((change) => (change.type === 'saved' ? [change.file.id] : [])))
    for (const id of synced) if (!remoteIds.has(id)) await removeLocal(id)
  }

  const storage: MindStorage = {
    listFiles: () => local.listFiles(),
    getFile: (id) => local.getFile(id),
    async saveFile(file) {
      await local.saveFile(file)
      push()
    },
    async deleteFile(id) {
      await local.deleteFile(id)
      push()
    },
    async saveAsset(asset) {
      await local.saveAsset(asset)
      push()
    },
    async getAsset(id) {
      const asset = await local.getAsset(id)
      if (asset) return asset
      try {
        const fetched = await remote.getAsset(id)
        if (fetched) await local.saveSyncedAsset(fetched)
        return fetched
      } catch (error) {
        onError(error)
        return undefined
      }
    },
  }

  return {
    storage,
    connect(next) {
      target = next
      let finishFirst: (result: FirstSyncResult) => void = () => {}
      firstSync = new Promise((resolve) => {
        finishFirst = resolve
      })
      const finish = (result: FirstSyncResult) => {
        clearTimeout(timer)
        finishFirst(result)
      }
      const timer = setTimeout(() => finish('timeout'), firstSyncTimeout)
      const hasWindow = typeof window !== 'undefined'
      if (typeof navigator !== 'undefined' && navigator.onLine === false) finish('offline')

      let stopWatch = () => {}
      let failed = false
      /** 監聽雲端；監聽失敗後由 online 事件重新監聽 */
      const watch = () => {
        failed = false
        let synced: string[] = []
        run(async () => {
          synced = (await local.listSyncRecords()).filter((r) => r.base && !r.deleted).map((r) => r.fileId)
        })
        let first = true
        stopWatch = remote.watchFiles(
          (received) => {
            const changes = received.flatMap((change): RemoteChange[] => {
              if (change.type === 'deleted') return [change]
              const file = readRemoteFile(change.file)
              return file ? [{ type: 'saved', file }] : []
            })
            const initial = first
            first = false
            run(async () => {
              if (initial) await receiveInitial(received, synced)
              for (const change of changes) {
                if (change.type === 'deleted') await removeLocal(change.id)
                else if (await absorb(change.file)) push()
              }
              if (initial) {
                ready = true
                push()
                finish('synced')
              }
            })
          },
          (error) => {
            failed = true
            onError(error)
            finish('failed')
          },
        )
      }
      watch()
      const onOnline = () => {
        if (failed) {
          stopWatch()
          watch()
        }
        push()
      }
      if (hasWindow) window.addEventListener('online', onOnline)
      return () => {
        clearTimeout(timer)
        stopWatch()
        if (hasWindow) window.removeEventListener('online', onOnline)
        target = null
        ready = false
      }
    },
    push,
    async idle() {
      let current: Promise<void>
      do {
        current = queue
        await current
      } while (current !== queue)
    },
    firstSync: () => firstSync,
  }
}
