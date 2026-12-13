const KEY = 'sprout-current-folder-only'

/** 記住這台裝置是否「只顯示目前資料夾」（不跨裝置同步） */
export interface CurrentFolderOnlyStorage {
  get(): boolean
  set(on: boolean): void
}

/** 沒有紀錄或瀏覽器不允許存取時為關閉；寫入失敗則忽略 */
export function createCurrentFolderOnlyStorage(
  storage: Pick<Storage, 'getItem' | 'setItem'> = localStorage,
): CurrentFolderOnlyStorage {
  return {
    get() {
      try {
        return storage.getItem(KEY) === 'true'
      } catch {
        return false
      }
    },
    set(on) {
      try {
        storage.setItem(KEY, String(on))
      } catch {
        // 無法記住時，下次開啟為關閉
      }
    },
  }
}
