import { describe, expect, it } from 'vitest'
import { createPanelMaximizedStorage } from './panelMaximized'

function memory(initial?: string) {
  let value = initial ?? null
  return { getItem: () => value, setItem: (_: string, next: string) => void (value = next) }
}

describe('panelMaximized', () => {
  it('第一次使用或紀錄不正確時為原本大小', () => {
    expect(createPanelMaximizedStorage(memory()).get()).toBe(false)
    expect(createPanelMaximizedStorage(memory('x')).get()).toBe(false)
  })

  it('記住放大與原本大小', () => {
    const storage = createPanelMaximizedStorage(memory())
    storage.set(true)
    expect(storage.get()).toBe(true)
    storage.set(false)
    expect(storage.get()).toBe(false)
  })

  it('瀏覽器不允許存取時使用預設，不拋出錯誤', () => {
    const fail = () => {
      throw new Error('denied')
    }
    const storage = createPanelMaximizedStorage({ getItem: fail, setItem: fail })
    expect(() => storage.set(true)).not.toThrow()
    expect(storage.get()).toBe(false)
  })
})
