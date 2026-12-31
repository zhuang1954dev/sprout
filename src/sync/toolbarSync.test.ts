import { describe, expect, it } from 'vitest'
import type { ToolbarLayouts } from '../core/actionLayout'
import { DEFAULT_ACTION_BAR } from '../core/actionLayout'
import { createToolbarStore } from '../store/toolbarStore'
import type { SettingsRemote } from './remote'
import { connectToolbarSync } from './toolbarSync'

/** 多台裝置共用的雲端文件；offline 時寫入失敗 */
function memoryCloud() {
  let doc: unknown
  let writes = 0
  const listeners = new Set<(value: unknown) => void>()
  const device = () => {
    const state = { offline: false }
    const remote: SettingsRemote<ToolbarLayouts> = {
      watch(onChange) {
        const listener = (value: unknown) => {
          if (!state.offline) onChange(value)
        }
        listeners.add(listener)
        listener(doc)
        return () => listeners.delete(listener)
      },
      async update(update) {
        if (state.offline) throw new Error('offline')
        const next = update(doc)
        if (!next) return
        doc = next
        writes++
        for (const listener of listeners) listener(doc)
      },
    }
    return { state, remote }
  }
  return {
    device,
    get doc() {
      return doc as ToolbarLayouts | undefined
    },
    get writes() {
      return writes
    },
  }
}

const storage = () => ({ getToolbar: async () => undefined, saveToolbar: async () => {} })
const flush = () => new Promise((resolve) => setTimeout(resolve, 0))

function connect(cloud: ReturnType<typeof memoryCloud>, now: () => number) {
  const { state, remote } = cloud.device()
  const store = createToolbarStore(storage(), now)
  let online = () => {}
  const events = {
    addEventListener: (_: string, listener: unknown) => void (online = listener as () => void),
    removeEventListener: () => {},
  } as Pick<Window, 'addEventListener' | 'removeEventListener'>
  connectToolbarSync(store, remote, events)
  return { store, state, goOnline: () => ((state.offline = false), online()) }
}

describe('connectToolbarSync', () => {
  it('在電腦調整後另一台也套用，手機的排列不變', async () => {
    const cloud = memoryCloud()
    const a = connect(cloud, () => 10)
    const b = connect(cloud, () => 20)
    a.store.setBar('desktop', ['edit', 'delete', 'style'])
    await flush()
    expect(b.store.getState().desktop.actions).toEqual(['edit', 'delete', 'style'])
    expect(b.store.getState().mobile.actions).toEqual(DEFAULT_ACTION_BAR.mobile)
  })

  it('一台離線改電腦排列、另一台改手機排列，合併後兩邊都保留', async () => {
    const cloud = memoryCloud()
    const a = connect(cloud, () => 10)
    const b = connect(cloud, () => 20)
    a.state.offline = true
    a.store.setBar('desktop', ['edit', 'delete'])
    b.store.setBar('mobile', ['edit', 'tag'])
    await flush()
    a.goOnline()
    await flush()
    const merged = { desktop: { actions: ['edit', 'delete'], updatedAt: 10 }, mobile: { actions: ['edit', 'tag'], updatedAt: 20 } }
    expect(cloud.doc).toEqual(merged)
    expect(a.store.getState()).toEqual(merged)
    expect(b.store.getState()).toEqual(merged)
  })

  it('兩台都改電腦排列時以較晚的為準', async () => {
    const cloud = memoryCloud()
    const a = connect(cloud, () => 10)
    const b = connect(cloud, () => 20)
    a.state.offline = true
    a.store.setBar('desktop', ['edit'])
    b.store.setBar('desktop', ['delete'])
    await flush()
    a.goOnline()
    await flush()
    expect(cloud.doc?.desktop.actions).toEqual(['delete'])
  })

  it('沒有調整過時不寫入雲端', async () => {
    const cloud = memoryCloud()
    connect(cloud, () => 10)
    await flush()
    expect(cloud.writes).toBe(0)
  })
})
