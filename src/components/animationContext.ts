import { createContext, useContext, useSyncExternalStore } from 'react'
import type { AnimationSettings } from '../core/animation'
import type { AnimationStore } from '../store/animationStore'

export const AnimationStoreContext = createContext<AnimationStore | null>(null)

export function useAnimationStore(): AnimationStore {
  const store = useContext(AnimationStoreContext)
  if (!store) throw new Error('缺少 AnimationStoreContext')
  return store
}

export function useAnimation(): AnimationSettings {
  const store = useAnimationStore()
  return useSyncExternalStore(store.subscribe, store.getState)
}
