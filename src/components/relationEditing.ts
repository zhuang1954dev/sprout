import { useSyncExternalStore } from 'react'

/** 正在編輯標籤的關聯線：畫布進入、結束編輯時設定，編輯面板依此開啟 */
let editing: string | null = null
const listeners = new Set<() => void>()

export function setEditingRelation(id: string | null) {
  if (editing === id) return
  editing = id
  listeners.forEach((listener) => listener())
}

const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function useEditingRelation(): string | null {
  return useSyncExternalStore(subscribe, () => editing)
}
