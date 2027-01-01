import type { EditWay } from '../core/editWay'
import { DESKTOP_MODES, PANEL_POSITIONS } from '../core/editWay'

const KEY = 'sprout-edit-way'

/** 記住這台裝置選擇的編輯方式（不跨裝置同步）；沒有選過的部分省略 */
export interface EditWayStorage {
  get(): Partial<EditWay>
  set(way: Partial<EditWay>): void
}

/** 各欄位分開檢查，不正確的欄位視為沒有選過 */
function parse(text: string | null): Partial<EditWay> {
  const value = (JSON.parse(text ?? 'null') ?? {}) as Partial<Record<keyof EditWay, unknown>>
  const position = PANEL_POSITIONS.find((item) => item.position === value.position)?.position
  const mode = DESKTOP_MODES.find((item) => item === value.mode)
  return { ...(position && { position }), ...(mode && { mode }) }
}

/** 沒有紀錄、紀錄不正確或瀏覽器不允許存取時視為沒有選過；寫入失敗則忽略 */
export function createEditWayStorage(storage: Pick<Storage, 'getItem' | 'setItem'> = localStorage): EditWayStorage {
  return {
    get() {
      try {
        return parse(storage.getItem(KEY))
      } catch {
        return {}
      }
    },
    set(way) {
      try {
        storage.setItem(KEY, JSON.stringify(way))
      } catch {
        // 無法記住時，下次開啟使用預設
      }
    },
  }
}
