const KEY = 'sprout-document-view'

/** 整張 Markdown 有沒有開著、開著時是否放大 */
export interface DocumentView {
  open: boolean
  maximized: boolean
}

/** 記住這台裝置有沒有開著整張 Markdown，所有畫布與檔案共用（不跨裝置同步） */
export interface DocumentViewStorage {
  get(): DocumentView
  set(view: DocumentView): void
}

/** 沒有紀錄、紀錄不正確或瀏覽器不允許存取時為關閉；寫入失敗則忽略 */
export function createDocumentViewStorage(storage: Pick<Storage, 'getItem' | 'setItem'> = localStorage): DocumentViewStorage {
  return {
    get() {
      try {
        const value = storage.getItem(KEY)
        return { open: value === 'open' || value === 'maximized', maximized: value === 'maximized' }
      } catch {
        return { open: false, maximized: false }
      }
    },
    set({ open, maximized }) {
      try {
        storage.setItem(KEY, !open ? 'closed' : maximized ? 'maximized' : 'open')
      } catch {
        // 無法記住時，下次開啟為關閉
      }
    },
  }
}
