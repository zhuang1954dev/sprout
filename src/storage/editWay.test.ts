import { describe, expect, it } from 'vitest'
import { createEditWayStorage } from './editWay'

const KEY = 'sprout-edit-way'

function memoryStorage() {
  const map = new Map<string, string>()
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => void map.set(key, value),
  }
}

describe('editWay', () => {
  it('沒有紀錄時視為沒有選過', () => {
    expect(createEditWayStorage('item', memoryStorage()).get()).toEqual({})
  })

  it('記住選擇的編輯方式', () => {
    const backing = memoryStorage()
    createEditWayStorage('item', backing).set({ position: 'bottom', mode: 'stacked' })
    expect(createEditWayStorage('item', backing).get()).toEqual({ position: 'bottom', mode: 'stacked' })
  })

  it('記住面板在節點旁邊', () => {
    const backing = memoryStorage()
    createEditWayStorage('item', backing).set({ position: 'nodeBelow', mode: 'source' })
    expect(createEditWayStorage('item', backing).get()).toEqual({ position: 'nodeBelow', mode: 'source' })
  })

  it('編輯節點與整張 Markdown 分開記住，改其中一個時另一個不變', () => {
    const backing = memoryStorage()
    const item = createEditWayStorage('item', backing)
    const doc = createEditWayStorage('document', backing)
    item.set({ position: 'left', mode: 'source' })
    expect(doc.get()).toEqual({})
    doc.set({ position: 'bottom', mode: 'stacked' })
    expect(item.get()).toEqual({ position: 'left', mode: 'source' })
  })

  it('紀錄無法解析時視為沒有選過，只略過不正確的欄位', () => {
    for (const [text, expected] of [
      ['{', {}],
      ['null', {}],
      ['"left"', {}],
      [JSON.stringify({ position: 'top', mode: 'render' }), { mode: 'render' }],
      [JSON.stringify({ position: 'left', mode: 'both' }), { position: 'left' }],
    ] as const) {
      const backing = memoryStorage()
      backing.setItem(KEY, text)
      expect(createEditWayStorage('item', backing).get()).toEqual(expected)
    }
  })

  it('瀏覽器不允許存取時視為沒有選過，寫入不拋錯', () => {
    const fail = () => {
      throw new Error('denied')
    }
    const ways = createEditWayStorage('item', { getItem: fail, setItem: fail })
    expect(ways.get()).toEqual({})
    expect(() => ways.set({ mode: 'source' })).not.toThrow()
  })
})
