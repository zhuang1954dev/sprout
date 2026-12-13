import type { AnimationPatch, AnimationSettings } from '../core/animation'
import * as animation from '../core/animation'
import type { AnimationStorage } from '../storage/storage'

export interface AnimationStore {
  getState(): AnimationSettings
  subscribe(listener: () => void): () => void
  /** 讀取本機儲存的設定；比目前的舊時不套用 */
  load(): Promise<void>
  /** 套用其他裝置的設定：比目前的新才套用並存到本機 */
  applyRemote(next: AnimationSettings): void
  update(patch: AnimationPatch): void
}

export function createAnimationStore(storage: AnimationStorage, now: () => number = Date.now): AnimationStore {
  let state = animation.DEFAULT_ANIMATION
  const listeners = new Set<() => void>()

  const set = (next: AnimationSettings, save: boolean) => {
    if (next === state) return
    state = next
    if (save) void storage.saveAnimation(next)
    for (const listener of listeners) listener()
  }

  return {
    getState: () => state,
    subscribe(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    async load() {
      const saved = animation.parseAnimation(await storage.getAnimation())
      if (saved && saved.updatedAt > state.updatedAt) set(saved, false)
    },
    applyRemote(next) {
      if (next.updatedAt > state.updatedAt) set(next, true)
    },
    update: (patch) => set(animation.updateAnimation(state, patch, now()), true),
  }
}
