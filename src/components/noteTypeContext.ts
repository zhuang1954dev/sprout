import { createContext, useContext, useSyncExternalStore } from 'react'
import type { NoteTypeSettings } from '../core/noteTypes'
import type { NoteTypeStore } from '../store/noteTypeStore'

export const NoteTypeStoreContext = createContext<NoteTypeStore | null>(null)

export function useNoteTypeStore(): NoteTypeStore {
  const store = useContext(NoteTypeStoreContext)
  if (!store) throw new Error('缺少 NoteTypeStoreContext')
  return store
}

export function useNoteTypes(): NoteTypeSettings {
  const store = useNoteTypeStore()
  return useSyncExternalStore(store.subscribe, store.getState)
}
