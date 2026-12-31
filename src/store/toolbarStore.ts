import type { ActionDevice, NodeActionId, ToolbarLayouts } from '../core/actionLayout'
import * as layout from '../core/actionLayout'
import type { ToolbarStorage } from '../storage/storage'

export interface ToolbarStore {
  getState(): ToolbarLayouts
  subscribe(listener: () => void): () => void
  /** 讀取本機儲存的排列；比目前的舊時不套用 */
  load(): Promise<void>
  /** 套用其他裝置的排列：電腦與手機分開比對，比目前的新才套用並存到本機 */
  applyRemote(next: ToolbarLayouts): void
  setBar(device: ActionDevice, actions: readonly NodeActionId[]): void
}

export function createToolbarStore(storage: ToolbarStorage, now: () => number = Date.now): ToolbarStore {
  let state = layout.DEFAULT_TOOLBAR
  const listeners = new Set<() => void>()

  const set = (next: ToolbarLayouts, save: boolean) => {
    if (next === state) return
    state = next
    if (save) void storage.saveToolbar(next)
    for (const listener of listeners) listener()
  }

  return {
    getState: () => state,
    subscribe(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    async load() {
      const saved = layout.parseToolbar(await storage.getToolbar())
      if (!saved) return
      // 讀取完成前已調整其中一份時，合併的結果要再存一次，另一份才不會被預設蓋掉
      const merged = layout.mergeToolbar(saved, state)
      set(merged, merged !== saved)
    },
    applyRemote: (next) => set(layout.mergeToolbar(state, next), true),
    setBar: (device, actions) => set(layout.setBar(state, device, actions, now()), true),
  }
}
