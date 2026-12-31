import { describe, expect, it } from 'vitest'
import type { ToolbarLayouts } from '../core/actionLayout'
import { DEFAULT_TOOLBAR, setBar } from '../core/actionLayout'
import { createToolbarStore } from './toolbarStore'

function memoryStorage(saved?: ToolbarLayouts) {
  return {
    saved,
    getToolbar() {
      return Promise.resolve(this.saved)
    },
    async saveToolbar(layouts: ToolbarLayouts) {
      this.saved = layouts
    },
  }
}

describe('toolbarStore', () => {
  it('調整後存到本機，重新載入時讀回', async () => {
    const storage = memoryStorage()
    createToolbarStore(storage, () => 10).setBar('desktop', ['edit', 'delete'])
    const store = createToolbarStore(storage)
    await store.load()
    expect(store.getState().desktop).toEqual({ actions: ['edit', 'delete'], updatedAt: 10 })
    expect(store.getState().mobile).toEqual(DEFAULT_TOOLBAR.mobile)
  })

  it('讀取完成前調整電腦的排列，本機原有的手機排列保留', async () => {
    const storage = memoryStorage(setBar(DEFAULT_TOOLBAR, 'mobile', ['edit'], 5))
    const store = createToolbarStore(storage, () => 10)
    const loading = store.load()
    store.setBar('desktop', ['delete'])
    await loading
    expect(store.getState().mobile.actions).toEqual(['edit'])
    expect(storage.saved).toEqual(store.getState())
  })

  it('其他裝置的排列只套用較新的那一份', () => {
    const storage = memoryStorage()
    const store = createToolbarStore(storage, () => 10)
    store.setBar('desktop', ['edit'])
    store.applyRemote({ desktop: { actions: ['delete'], updatedAt: 5 }, mobile: { actions: ['tag'], updatedAt: 5 } })
    expect(store.getState().desktop.actions).toEqual(['edit'])
    expect(store.getState().mobile.actions).toEqual(['tag'])
    expect(storage.saved).toEqual(store.getState())
  })
})
