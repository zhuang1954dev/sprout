const KEY = 'sprout-document-view'

/** 記住這台裝置有沒有開著整張 Markdown，所有畫布與檔案共用（不跨裝置同步） */
export interface DocumentViewStorage {
  get(): boolean
  set(open: boolean): void
}

/** 沒有紀錄、紀錄不正確或瀏覽器不允許存取時為關閉；寫入失敗則忽略 */
export function createDocumentViewStorage(storage: Pick<Storage, 'getItem' | 'setItem'> = localStorage): DocumentViewStorage {
  return {
    get() {
      try {
        return storage.getItem(KEY) === 'open'
      } catch {
        return false
      }
    },
    set(open) {
      try {
        storage.setItem(KEY, open ? 'open' : 'closed')
      } catch {
        // 無法記住時，下次開啟為關閉
      }
    },
  }
}
