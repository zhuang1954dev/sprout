import { describe, expect, it } from 'vitest'
import type { AnimationSettings } from '../core/animation'
import { DEFAULT_ANIMATION } from '../core/animation'
import { createAnimationStore } from './animationStore'

function memoryStorage(initial?: unknown) {
  let saved = initial as AnimationSettings | undefined
  return {
    getAnimation: async () => saved,
    saveAnimation: async (s: AnimationSettings) => {
      saved = s
    },
    saved: () => saved,
  }
}

describe('animationStore', () => {
  it('沒有設定時使用預設值', async () => {
    const store = createAnimationStore(memoryStorage())
    await store.load()
    expect(store.getState()).toBe(DEFAULT_ANIMATION)
  })

  it('修改後存到本機，重新載入仍是修改後的值', async () => {
    const storage = memoryStorage()
    createAnimationStore(storage, () => 10).update({ enabled: false, durationMs: 500 })
    const reopened = createAnimationStore(storage)
    await reopened.load()
    expect(reopened.getState()).toMatchObject({ enabled: false, durationMs: 500, updatedAt: 10 })
  })

  it('本機資料損壞時維持預設值', async () => {
    const store = createAnimationStore(memoryStorage({ enabled: 1, updatedAt: 5 }))
    await store.load()
    expect(store.getState()).toBe(DEFAULT_ANIMATION)
  })

  it('applyRemote：比目前的新才套用並存到本機', () => {
    const storage = memoryStorage()
    const store = createAnimationStore(storage, () => 10)
    store.update({ delayMs: 100 })
    store.applyRemote({ ...DEFAULT_ANIMATION, delayMs: 900, updatedAt: 5 })
    expect(store.getState().delayMs).toBe(100)
    store.applyRemote({ ...DEFAULT_ANIMATION, delayMs: 900, updatedAt: 20 })
    expect(store.getState().delayMs).toBe(900)
    expect(storage.saved()?.delayMs).toBe(900)
  })

  it('通知訂閱者；沒有變化時不通知', () => {
    const store = createAnimationStore(memoryStorage(), () => 10)
    let count = 0
    store.subscribe(() => count++)
    store.update({ durationMs: 300 })
    store.update({ durationMs: 300 })
    expect(count).toBe(1)
  })
})
