const KEY = 'sprout-edit-panel-dock'

export interface PanelSize {
  width: number
  height: number
}

export interface FloatingRect extends PanelSize {
  x: number
  y: number
}

/** 編輯面板在各位置的大小（浮動時含所在的地方）；null 時使用預設；固定在右側時沿用右側欄寬度（見 sideWidth） */
export interface EditPanelDock {
  leftWidth: number | null
  bottomHeight: number | null
  floating: FloatingRect | null
  nodeRight: PanelSize | null
  nodeBelow: PanelSize | null
}

/** 記住這台裝置上次的編輯面板大小（不跨裝置同步） */
export interface EditPanelDockStorage {
  get(): EditPanelDock
  set(dock: EditPanelDock): void
}

const isNumber = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value)
const isSize = (value: unknown): value is number => isNumber(value) && value > 0

function parseSize(value: unknown): PanelSize | null {
  const { width, height } = (value ?? {}) as Partial<Record<keyof PanelSize, unknown>>
  return isSize(width) && isSize(height) ? { width, height } : null
}

function parseRect(value: unknown): FloatingRect | null {
  const { x, y } = (value ?? {}) as Partial<Record<keyof FloatingRect, unknown>>
  const size = parseSize(value)
  return size && isNumber(x) && isNumber(y) ? { x, y, ...size } : null
}

/** 各欄位分開檢查，不正確的欄位使用預設 */
function parse(text: string | null): EditPanelDock {
  const value = (JSON.parse(text ?? 'null') ?? {}) as Partial<Record<keyof EditPanelDock, unknown>>
  return {
    leftWidth: isSize(value.leftWidth) ? value.leftWidth : null,
    bottomHeight: isSize(value.bottomHeight) ? value.bottomHeight : null,
    floating: parseRect(value.floating),
    nodeRight: parseSize(value.nodeRight),
    nodeBelow: parseSize(value.nodeBelow),
  }
}

/** 沒有紀錄、紀錄不正確或瀏覽器不允許存取時使用預設大小；寫入失敗則忽略 */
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
        // 無法記住時，下次開啟使用預設大小
      }
    },
  }
}
