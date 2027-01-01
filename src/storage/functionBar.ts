const KEY = 'sprout-edit-function-bar'

/** 記住這台裝置是否顯示編輯面板的功能列（不跨裝置同步） */
export interface FunctionBarStorage {
  get(): boolean
  set(shown: boolean): void
}

/** 沒有紀錄、紀錄不正確或瀏覽器不允許存取時顯示；寫入失敗則忽略 */
export function createFunctionBarStorage(storage: Pick<Storage, 'getItem' | 'setItem'> = localStorage): FunctionBarStorage {
  return {
    get() {
      try {
        return storage.getItem(KEY) !== 'hidden'
      } catch {
        return true
      }
    },
    set(shown) {
      try {
        storage.setItem(KEY, shown ? 'shown' : 'hidden')
      } catch {
        // 無法記住時，下次開啟仍顯示
      }
    },
  }
}
