import type { EditWay } from '../core/editWay'
import { BESIDE_SIDES, DESKTOP_MODES, PANEL_POSITIONS } from '../core/editWay'

/** 編輯節點（含關聯線）與整張心智圖的 Markdown 分開記住 */
export type EditWayTarget = 'item' | 'document'

const KEYS: Record<EditWayTarget, string> = { item: 'sprout-edit-way', document: 'sprout-document-way' }

/** 記住這台裝置選擇的編輯方式（不跨裝置同步）；沒有選過的部分省略 */
export interface EditWayStorage {
  get(): Partial<EditWay>
  set(way: Partial<EditWay>): void
}

/** 各欄位分開檢查，不正確的欄位視為沒有選過 */
function parse(text: string | null): Partial<EditWay> {
  const value = (JSON.parse(text ?? 'null') ?? {}) as Partial<Record<keyof EditWay, unknown>>
  const position = [...BESIDE_SIDES, ...PANEL_POSITIONS].find((item) => item.position === value.position)?.position
  const mode = DESKTOP_MODES.find((item) => item === value.mode)
  return { ...(position && { position }), ...(mode && { mode }) }
}

/** 沒有紀錄、紀錄不正確或瀏覽器不允許存取時視為沒有選過；寫入失敗則忽略 */
export function createEditWayStorage(target: EditWayTarget, storage: Pick<Storage, 'getItem' | 'setItem'> = localStorage): EditWayStorage {
  return {
    get() {
      try {
        return parse(storage.getItem(KEYS[target]))
      } catch {
        return {}
      }
    },
    set(way) {
      try {
        storage.setItem(KEYS[target], JSON.stringify(way))
      } catch {
        // 無法記住時，下次開啟使用預設
      }
    },
  }
}
