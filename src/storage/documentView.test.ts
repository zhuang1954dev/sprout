import { describe, expect, it } from 'vitest'
import { createDocumentViewStorage } from './documentView'

function memory(initial?: string) {
  let value = initial ?? null
  return { getItem: () => value, setItem: (_: string, next: string) => void (value = next) }
}

describe('documentView', () => {
  it('第一次使用或紀錄不正確時為關閉', () => {
    expect(createDocumentViewStorage(memory()).get()).toBe(false)
    expect(createDocumentViewStorage(memory('x')).get()).toBe(false)
  })

  it('記住開著與關閉', () => {
    const storage = createDocumentViewStorage(memory())
    storage.set(true)
    expect(storage.get()).toBe(true)
    storage.set(false)
    expect(storage.get()).toBe(false)
  })

  it('瀏覽器不允許存取時使用預設，不拋出錯誤', () => {
    const fail = () => {
      throw new Error('denied')
    }
    const storage = createDocumentViewStorage({ getItem: fail, setItem: fail })
    expect(() => storage.set(true)).not.toThrow()
    expect(storage.get()).toBe(false)
  })
})
