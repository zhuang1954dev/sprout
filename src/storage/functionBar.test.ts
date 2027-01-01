import { describe, expect, it } from 'vitest'
import { createFunctionBarStorage } from './functionBar'

function memoryStorage() {
  const map = new Map<string, string>()
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => void map.set(key, value),
  }
}

describe('functionBar', () => {
  it('預設顯示', () => {
    expect(createFunctionBarStorage(memoryStorage()).get()).toBe(true)
  })

  it('記住上次的選擇', () => {
    const backing = memoryStorage()
    createFunctionBarStorage(backing).set(false)
    expect(createFunctionBarStorage(backing).get()).toBe(false)
    createFunctionBarStorage(backing).set(true)
    expect(createFunctionBarStorage(backing).get()).toBe(true)
  })

  it('紀錄不正確時顯示', () => {
    const backing = memoryStorage()
    backing.setItem('sprout-edit-function-bar', 'x')
    expect(createFunctionBarStorage(backing).get()).toBe(true)
  })

  it('瀏覽器不允許存取時顯示，寫入不出錯', () => {
    const failing = {
      getItem: () => {
        throw new Error('denied')
      },
      setItem: () => {
        throw new Error('denied')
      },
    }
    const bar = createFunctionBarStorage(failing)
    expect(() => bar.set(false)).not.toThrow()
    expect(bar.get()).toBe(true)
  })
})
