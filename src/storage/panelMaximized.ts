const KEY = 'sprout-panel-maximized'

/** 記住這台裝置的編輯面板有沒有放大，編輯節點、關聯線與整張 Markdown 共用（不跨裝置同步） */
export interface PanelMaximizedStorage {
  get(): boolean
  set(maximized: boolean): void
}

/** 沒有紀錄、紀錄不正確或瀏覽器不允許存取時為原本大小；寫入失敗則忽略 */
export function createPanelMaximizedStorage(storage: Pick<Storage, 'getItem' | 'setItem'> = localStorage): PanelMaximizedStorage {
  return {
    get() {
      try {
        return storage.getItem(KEY) === 'maximized'
      } catch {
        return false
      }
    },
    set(maximized) {
      try {
        storage.setItem(KEY, maximized ? 'maximized' : 'normal')
      } catch {
        // 無法記住時，下次開啟為原本大小
      }
    },
  }
}
