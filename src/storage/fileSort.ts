import { DEFAULT_SORT } from '../core/fileList'
import type { FileSort } from '../core/fileList'

const KEY = 'sprout-file-sort'

/** 記住這台裝置的檔案列表排序（不跨裝置同步） */
export interface FileSortStorage {
  get(): FileSort
  set(sort: FileSort): void
}

/** 沒有紀錄、紀錄不正確或瀏覽器不允許存取時為預設排序（更新時間由新到舊）；寫入失敗則忽略 */
export function createFileSortStorage(storage: Pick<Storage, 'getItem' | 'setItem'> = localStorage): FileSortStorage {
  return {
    get() {
      try {
        const value: unknown = JSON.parse(storage.getItem(KEY) ?? 'null')
        if (typeof value !== 'object' || value === null) return DEFAULT_SORT
        const { key, order } = value as Record<string, unknown>
        if ((key === 'name' || key === 'updatedAt') && (order === 'asc' || order === 'desc')) return { key, order }
        return DEFAULT_SORT
      } catch {
        return DEFAULT_SORT
      }
    },
    set(sort) {
      try {
        storage.setItem(KEY, JSON.stringify(sort))
      } catch {
        // 無法記住時，下次開啟使用預設排序
      }
    },
  }
}
