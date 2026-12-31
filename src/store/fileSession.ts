import { createId } from '../core/id'
import type { MindFile } from '../core/model'
import { createFile, renameFile } from '../core/operations'
import type { FileSummary, MindStorage } from '../storage/storage'
import type { EditorStore } from './editorStore'
import { NEW_ROOT_TEXT, savedFile } from './editorStore'

export const NEW_FILE_TITLE = '未命名'
export { NEW_ROOT_TEXT }
const SAVE_DELAY = 500

/** 建立時不開啟任何檔案（不存檔、不上傳），由 open 或 create 開啟；目前的檔案被刪除後也回到沒有開啟檔案的狀態 */
export interface FileSession {
  list(): Promise<FileSummary[]>
  open(id: string): Promise<void>
  create(): Promise<void>
  rename(id: string, title: string): Promise<void>
  remove(id: string): Promise<void>
  /** 修改檔案的所屬資料夾或釘選（不改變更新時間，不納入復原紀錄） */
  organize(id: string, change: (file: MindFile) => MindFile): Promise<void>
  /** 立即儲存尚未存檔的變更 */
  flush(): Promise<void>
  /** 儲存匯入的檔案與其圖片；open 為 false 時不開啟（預設開啟） */
  importFile(file: MindFile, assets: { id: string; blob: Blob }[], options?: { open?: boolean }): Promise<void>
  /** 讀取檔案目前的內容（目前開啟的檔案先存檔），不開啟 */
  read(id: string): Promise<MindFile | undefined>
  /** 將圖片存到目前檔案，回傳圖片 ID */
  saveImage(blob: Blob): Promise<string>
  loadImage(id: string): Promise<Blob | undefined>
  /** 目前開啟的檔案 ID，尚未開啟時為空字串 */
  openFileId(): string
  /** 沒有節點、關聯線標籤或整張 Markdown 在編輯中時完成 */
  whenIdle(): Promise<void>
  /** 目前開啟的檔案被其他裝置修改：顯示合併後的版本（已存入本機快照） */
  applyRemote(file: MindFile): void
  /** 檔案被其他裝置刪除（已從本機快照移除）：是目前開啟的檔案時關閉，不開啟其他檔案 */
  closeRemoved(id: string): Promise<void>
}

export interface FileSessionOptions {
  delay?: number
  /** 目前開啟的檔案被刪除而關閉時呼叫；elsewhere 為在其他裝置刪除 */
  onClose?: (file: MindFile, elsewhere: boolean) => void
  /** 換成其他檔案前呼叫：編輯區把還沒記錄的輸入送出並結束編輯 */
  onLeave?: () => void
}

export function newFile(now: number = Date.now()): MindFile {
  return renameFile(createFile(NEW_ROOT_TEXT, now), NEW_FILE_TITLE, now)
}

export function createFileSession(
  store: EditorStore,
  storage: MindStorage,
  { delay = SAVE_DELAY, onClose, onLeave }: FileSessionOptions = {},
): FileSession {
  let saved: MindFile | null = null
  let timer: ReturnType<typeof setTimeout> | undefined

  const present = () => savedFile(store.getState())
  const isOpen = (id: string) => saved !== null && id === present().id

  const cancelPending = () => {
    clearTimeout(timer)
    timer = undefined
  }

  const flush = async () => {
    cancelPending()
    const file = present()
    if (saved === null || file === saved) return
    saved = file
    await storage.saveFile(file)
  }

  /** 換成另一個檔案；準備期間（例如匯入圖片時）繼續編輯的內容先存進原本的檔案 */
  const show = async (file: MindFile) => {
    while (saved !== null && (store.getState().session !== null || store.getState().document !== null || present() !== saved)) {
      onLeave?.()
      store.stopEditing()
      await settle()
    }
    cancelPending()
    saved = file
    store.loadFile(file)
  }

  /** 修改中的整張 Markdown 先存檔 */
  const settle = () => {
    store.commitDocument()
    return flush()
  }

  const create = async () => {
    await settle()
    const file = newFile()
    await storage.saveFile(file)
    await show(file)
  }

  /** 關閉目前的檔案；之後的變更不再存檔 */
  const close = (elsewhere: boolean) => {
    store.stopEditing()
    cancelPending()
    const file = present()
    saved = null
    onClose?.(file, elsewhere)
  }

  store.subscribe(() => {
    if (saved === null || present() === saved) return
    cancelPending()
    timer = setTimeout(() => void flush(), delay)
  })

  return {
    list: () => storage.listFiles(),
    async open(id) {
      if (isOpen(id)) return
      await settle()
      const file = await storage.getFile(id)
      if (file) await show(file)
    },
    create,
    async rename(id, title) {
      if (isOpen(id)) {
        store.setTitle(title)
        await flush()
        return
      }
      const file = await storage.getFile(id)
      if (file) await storage.saveFile(renameFile(file, title))
    },
    async organize(id, change) {
      if (isOpen(id)) {
        store.organize(change)
        await flush()
        return
      }
      const file = await storage.getFile(id)
      if (file) await storage.saveFile(change(file))
    },
    async remove(id) {
      if (isOpen(id)) close(false)
      await storage.deleteFile(id)
    },
    flush,
    async importFile(file, assets, { open = true } = {}) {
      await settle()
      for (const { id, blob } of assets) {
        await storage.saveAsset({ id, fileId: file.id, blob, updatedAt: file.updatedAt })
      }
      await storage.saveFile(file)
      if (open) await show(file)
    },
    async read(id) {
      await settle()
      return storage.getFile(id)
    },
    async saveImage(blob) {
      const id = createId()
      await storage.saveAsset({ id, fileId: present().id, blob, updatedAt: Date.now() })
      return id
    },
    async loadImage(id) {
      return (await storage.getAsset(id))?.blob
    },
    openFileId: () => (saved === null ? '' : present().id),
    whenIdle() {
      const idle = () => store.getState().session === null && store.getState().document === null
      if (idle()) return Promise.resolve()
      return new Promise((resolve) => {
        const unsubscribe = store.subscribe(() => {
          if (!idle()) return
          unsubscribe()
          resolve()
        })
      })
    },
    applyRemote(file) {
      if (!isOpen(file.id)) return
      cancelPending()
      saved = file
      store.applyRemote(file)
    },
    async closeRemoved(id) {
      if (isOpen(id)) close(true)
    },
  }
}
