const KEY = 'sprout-edit-panel-dock'

/** 編輯面板的位置：固定在右側、左側、下方，或浮動 */
export type EditPanelPosition = 'right' | 'left' | 'bottom' | 'floating'

export interface FloatingRect {
  x: number
  y: number
  width: number
  height: number
}

/** 大小為 null 時使用預設；固定在右側時沿用右側欄寬度（見 sideWidth） */
export interface EditPanelDock {
  position: EditPanelPosition
  leftWidth: number | null
  bottomHeight: number | null
  floating: FloatingRect | null
}

/** 記住這台裝置上次的編輯面板位置與各位置的大小（不跨裝置同步） */
export interface EditPanelDockStorage {
  get(): EditPanelDock
  set(dock: EditPanelDock): void
}

const POSITIONS: readonly EditPanelPosition[] = ['right', 'left', 'bottom', 'floating']

const isNumber = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value)
const isSize = (value: unknown): value is number => isNumber(value) && value > 0

function parseRect(value: unknown): FloatingRect | null {
  const { x, y, width, height } = (value ?? {}) as Partial<Record<keyof FloatingRect, unknown>>
  return isNumber(x) && isNumber(y) && isSize(width) && isSize(height) ? { x, y, width, height } : null
}

/** 各欄位分開檢查，不正確的欄位使用預設 */
function parse(text: string | null): EditPanelDock {
  const value = (JSON.parse(text ?? 'null') ?? {}) as Partial<Record<keyof EditPanelDock, unknown>>
  return {
    position: POSITIONS.find((position) => position === value.position) ?? 'right',
    leftWidth: isSize(value.leftWidth) ? value.leftWidth : null,
    bottomHeight: isSize(value.bottomHeight) ? value.bottomHeight : null,
    floating: parseRect(value.floating),
  }
}

/** 沒有紀錄、紀錄不正確或瀏覽器不允許存取時固定在右側、使用預設大小；寫入失敗則忽略 */
export function createEditPanelDockStorage(
  storage: Pick<Storage, 'getItem' | 'setItem'> = localStorage,
): EditPanelDockStorage {
  return {
    get() {
      try {
        return parse(storage.getItem(KEY))
      } catch {
        return parse(null)
      }
    },
    set(dock) {
      try {
        storage.setItem(KEY, JSON.stringify(dock, (_, value: unknown) => (typeof value === 'number' ? Math.round(value) : value)))
      } catch {
        // 無法記住時，下次開啟使用預設位置
      }
    },
  }
}
