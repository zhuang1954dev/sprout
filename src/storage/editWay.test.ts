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
    expect(createEditWayStorage(memoryStorage()).get()).toEqual({})
  })

  it('記住選擇的編輯方式', () => {
    const backing = memoryStorage()
    createEditWayStorage(backing).set({ position: 'bottom', mode: 'stacked' })
    expect(createEditWayStorage(backing).get()).toEqual({ position: 'bottom', mode: 'stacked' })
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
      expect(createEditWayStorage(backing).get()).toEqual(expected)
    }
  })

  it('瀏覽器不允許存取時視為沒有選過，寫入不拋錯', () => {
    const fail = () => {
      throw new Error('denied')
    }
    const ways = createEditWayStorage({ getItem: fail, setItem: fail })
    expect(ways.get()).toEqual({})
    expect(() => ways.set({ mode: 'source' })).not.toThrow()
  })
})
