import type { NodeStyle } from '../core/model'
import type { NoteTypeNameError, NoteTypeSettings } from '../core/noteTypes'
import * as noteTypes from '../core/noteTypes'
import type { NoteTypeStorage } from '../storage/storage'

export interface NoteTypeStore {
  getState(): NoteTypeSettings
  subscribe(listener: () => void): () => void
  /** 讀取本機儲存的設定；比目前的舊時不套用 */
  load(): Promise<void>
  /** 套用其他裝置的設定：比目前的新才套用並存到本機 */
  applyRemote(next: NoteTypeSettings): void
  /** 名稱不正確或重複時回傳原因，設定不變 */
  add(name: string): NoteTypeNameError | null
  rename(id: string, name: string): NoteTypeNameError | null
  remove(id: string): void
  /** id 為 null 時設定無類型 */
  setExpanded(id: string | null, expanded: boolean): void
  /** 修改類型（null 為無類型）的預設樣式並儲存；有預覽時以預覽前為基準 */
  setStyle(id: string | null, patch: Partial<NodeStyle>): void
  /** 預覽類型樣式：畫面立即更新，不儲存（例如拖曳透明度滑桿時） */
  previewStyle(id: string | null, patch: Partial<NodeStyle>): void
}

export function createNoteTypeStore(storage: NoteTypeStorage, now: () => number = Date.now): NoteTypeStore {
  let state = noteTypes.DEFAULT_NOTE_TYPE_SETTINGS
  /** 預覽樣式前的設定；setStyle 以它為基準 */
  let previewBase: NoteTypeSettings | null = null
  const listeners = new Set<() => void>()

  const set = (next: NoteTypeSettings, save: boolean) => {
    if (save) previewBase = null
    if (next === state) return
    state = next
    if (save) void storage.saveNoteTypes(next)
    for (const listener of listeners) listener()
  }

  const apply = (result: noteTypes.NoteTypeResult) => {
    if (!result.ok) return result.reason
    set(result.settings, true)
    return null
  }

  return {
    getState: () => state,
    subscribe(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    async load() {
      const saved = noteTypes.parseNoteTypeSettings(await storage.getNoteTypes())
      if (saved && saved.updatedAt > state.updatedAt) set(saved, false)
    },
    applyRemote(next) {
      if (next.updatedAt > state.updatedAt) set(next, true)
    },
    add: (name) => apply(noteTypes.addNoteType(state, name, now())),
    rename: (id, name) => apply(noteTypes.renameNoteType(state, id, name, now())),
    remove: (id) => set(noteTypes.removeNoteType(state, id, now()), true),
    setExpanded: (id, expanded) => set(noteTypes.setNoteTypeExpanded(state, id, expanded, now()), true),
    setStyle(id, patch) {
      const base = previewBase ?? state
      const next = noteTypes.setNoteTypeStyle(base, id, patch, now())
      if (next === base && base !== state) {
        // 預覽後選回原本的值：回到預覽前的設定，不儲存
        previewBase = null
        state = base
        for (const listener of listeners) listener()
        return
      }
      set(next, true)
    },
    previewStyle(id, patch) {
      previewBase ??= state
      const next = noteTypes.setNoteTypeStyle(previewBase, id, patch, now())
      set(next === previewBase ? previewBase : next, false)
    },
  }
}
