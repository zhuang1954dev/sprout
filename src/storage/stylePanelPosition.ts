const KEY = 'sprout-style-panel-position'

/** 電腦上樣式面板的位置：節點旁邊，或固定在右側 */
export type StylePanelPosition = 'beside' | 'right'

/** 記住這台裝置選過的樣式面板位置（不跨裝置同步） */
export interface StylePanelPositionStorage {
  get(): StylePanelPosition
  set(position: StylePanelPosition): void
}

/** 沒有紀錄、紀錄不正確或瀏覽器不允許存取時為「節點旁邊」；寫入失敗則忽略 */
export function createStylePanelPositionStorage(
  storage: Pick<Storage, 'getItem' | 'setItem'> = localStorage,
): StylePanelPositionStorage {
  return {
    get() {
      try {
        return storage.getItem(KEY) === 'right' ? 'right' : 'beside'
      } catch {
        return 'beside'
      }
    },
    set(position) {
      try {
        storage.setItem(KEY, position)
      } catch {
        // 無法記住時，下次開啟顯示在節點旁邊
      }
    },
  }
}
