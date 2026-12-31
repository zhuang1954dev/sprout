import { createContext, useContext, useSyncExternalStore } from 'react'
import type { ToolbarLayouts } from '../../core/actionLayout'
import type { ToolbarStore } from '../../store/toolbarStore'

export const ToolbarStoreContext = createContext<ToolbarStore | null>(null)

export function useToolbarStore(): ToolbarStore {
  const store = useContext(ToolbarStoreContext)
  if (!store) throw new Error('缺少 ToolbarStoreContext')
  return store
}

export function useToolbar(): ToolbarLayouts {
  const store = useToolbarStore()
  return useSyncExternalStore(store.subscribe, store.getState)
}
