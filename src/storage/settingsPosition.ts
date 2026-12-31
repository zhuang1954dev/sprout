import type { SettingsSection } from '../core/settingsSections'
import { SETTINGS_SECTIONS } from '../core/settingsSections'

const KEY = 'sprout-settings-position'

/** 記住這台裝置上次看的設定段落（不跨裝置同步） */
export interface SettingsPositionStorage {
  get(): SettingsSection
  set(section: SettingsSection): void
}

/** 沒有紀錄、紀錄不正確或瀏覽器不允許存取時為最上面的「畫面」；寫入失敗則忽略 */
export function createSettingsPositionStorage(
  storage: Pick<Storage, 'getItem' | 'setItem'> = localStorage,
): SettingsPositionStorage {
  return {
    get() {
      try {
        const value = storage.getItem(KEY)
        return SETTINGS_SECTIONS.find((section) => section === value) ?? SETTINGS_SECTIONS[0]
      } catch {
        return SETTINGS_SECTIONS[0]
      }
    },
    set(section) {
      try {
        storage.setItem(KEY, section)
      } catch {
        // 無法記住時，下次開啟從最上面開始
      }
    },
  }
}
