import { describe, expect, it } from 'vitest'
import { createDocumentViewStorage } from './documentView'

function memory(initial?: string) {
  let value = initial ?? null
  return { getItem: () => value, setItem: (_: string, next: string) => void (value = next) }
}

describe('documentView', () => {
  it('第一次使用或紀錄不正確時為關閉', () => {
    expect(createDocumentViewStorage(memory()).get()).toEqual({ open: false, maximized: false })
    expect(createDocumentViewStorage(memory('x')).get()).toEqual({ open: false, maximized: false })
  })

  it('記住開著與放大；關閉後不保留放大', () => {
    const storage = createDocumentViewStorage(memory())
    storage.set({ open: true, maximized: false })
    expect(storage.get()).toEqual({ open: true, maximized: false })
    storage.set({ open: true, maximized: true })
    expect(storage.get()).toEqual({ open: true, maximized: true })
    storage.set({ open: false, maximized: true })
    expect(storage.get()).toEqual({ open: false, maximized: false })
  })

  it('瀏覽器不允許存取時使用預設，不拋出錯誤', () => {
    const fail = () => {
      throw new Error('denied')
    }
    const storage = createDocumentViewStorage({ getItem: fail, setItem: fail })
    expect(() => storage.set({ open: true, maximized: false })).not.toThrow()
    expect(storage.get().open).toBe(false)
  })
})
