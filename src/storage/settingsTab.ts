const KEY = 'sprout-settings-tab'

/** 設定視窗的頁籤 */
export type SettingsTab = 'shortcuts' | 'palette' | 'noteTypes' | 'animation'

export const SETTINGS_TABS: readonly SettingsTab[] = ['shortcuts', 'palette', 'noteTypes', 'animation']
const DEFAULT_TAB: SettingsTab = 'shortcuts'

/** 記住這台裝置上次使用的設定頁籤（不跨裝置同步） */
export interface SettingsTabStorage {
  get(): SettingsTab
  set(tab: SettingsTab): void
}

/** 沒有紀錄、紀錄不正確或瀏覽器不允許存取時為「快捷鍵」；寫入失敗則忽略 */
export function createSettingsTabStorage(
  storage: Pick<Storage, 'getItem' | 'setItem'> = localStorage,
): SettingsTabStorage {
  return {
    get() {
      try {
        const value = storage.getItem(KEY)
        return SETTINGS_TABS.find((tab) => tab === value) ?? DEFAULT_TAB
      } catch {
        return DEFAULT_TAB
      }
    },
    set(tab) {
      try {
        storage.setItem(KEY, tab)
      } catch {
        // 無法記住時，下次開啟使用預設頁籤
      }
    },
  }
}
