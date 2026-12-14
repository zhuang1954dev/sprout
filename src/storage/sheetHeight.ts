const HEIGHT_KEY = 'sprout-sheet-height'
const PINNED_KEY = 'sprout-sheet-pinned'

/** 記住這台裝置手機底部面板的高度與釘選狀態（不跨裝置同步）；高度 null 為跟著內容變化 */
export interface SheetHeightStorage {
  getHeight(): number | null
  setHeight(height: number | null): void
  getPinned(): boolean
  setPinned(pinned: boolean): void
}

type Backing = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

/** 沒有紀錄、紀錄不正確或瀏覽器不允許存取時為預設值；寫入失敗則忽略 */
export function createSheetHeightStorage(storage: Backing = localStorage): SheetHeightStorage {
  const read = (key: string) => {
    try {
      return storage.getItem(key)
    } catch {
      return null
    }
  }
  const write = (key: string, value: string | null) => {
    try {
      if (value === null) storage.removeItem(key)
      else storage.setItem(key, value)
    } catch {
      // 無法記住時，下次開啟使用預設值
    }
  }
  return {
    getHeight() {
      const height = Number(read(HEIGHT_KEY) ?? NaN)
      return Number.isFinite(height) && height > 0 ? height : null
    },
    setHeight(height) {
      write(HEIGHT_KEY, height === null ? null : String(Math.round(height)))
    },
    getPinned() {
      return read(PINNED_KEY) === 'true'
    },
    setPinned(pinned) {
      write(PINNED_KEY, pinned ? 'true' : null)
    },
  }
}
