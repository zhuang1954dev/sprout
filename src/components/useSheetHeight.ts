import { useSyncExternalStore } from 'react'
import { createSheetHeightStorage } from '../storage/sheetHeight'

const sheetStorage = createSheetHeightStorage()
let state = { height: sheetStorage.getHeight(), pinned: sheetStorage.getPinned() }
const listeners = new Set<() => void>()

function update(next: Partial<typeof state>) {
  state = { ...state, ...next }
  listeners.forEach((listener) => listener())
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}

/** 手機底部面板（樣式、標籤）共用的高度與釘選狀態：這台裝置記住，不跨裝置同步；高度 null 為跟著內容變化 */
export function useSheetHeight() {
  const current = useSyncExternalStore(subscribe, () => state)
  return {
    ...current,
    setHeight(height: number | null) {
      sheetStorage.setHeight(height)
      update({ height: height === null ? null : Math.round(height) })
    },
    setPinned(pinned: boolean) {
      sheetStorage.setPinned(pinned)
      update({ pinned })
    },
  }
}
