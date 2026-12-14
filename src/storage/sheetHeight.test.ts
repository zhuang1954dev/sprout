import { describe, expect, it } from 'vitest'
import { createSheetHeightStorage } from './sheetHeight'

function memoryStorage() {
  const map = new Map<string, string>()
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => void map.set(key, value),
    removeItem: (key: string) => void map.delete(key),
  }
}

describe('sheetHeight', () => {
  it('沒有紀錄時跟著內容變化、未釘選', () => {
    const sheet = createSheetHeightStorage(memoryStorage())
    expect(sheet.getHeight()).toBeNull()
    expect(sheet.getPinned()).toBe(false)
  })

  it('記住上次的高度，取整數', () => {
    const backing = memoryStorage()
    createSheetHeightStorage(backing).setHeight(301.6)
    expect(createSheetHeightStorage(backing).getHeight()).toBe(302)
  })

  it('恢復跟著內容變化時清除紀錄', () => {
    const sheet = createSheetHeightStorage(memoryStorage())
    sheet.setHeight(300)
    sheet.setHeight(null)
    expect(sheet.getHeight()).toBeNull()
  })

  it('記住釘選狀態', () => {
    const backing = memoryStorage()
    createSheetHeightStorage(backing).setPinned(true)
    expect(createSheetHeightStorage(backing).getPinned()).toBe(true)
    createSheetHeightStorage(backing).setPinned(false)
    expect(createSheetHeightStorage(backing).getPinned()).toBe(false)
  })

  it('紀錄不正確時跟著內容變化', () => {
    const backing = memoryStorage()
    backing.setItem('sprout-sheet-height', 'abc')
    expect(createSheetHeightStorage(backing).getHeight()).toBeNull()
  })

  it('瀏覽器不允許存取時使用預設值，寫入不拋錯', () => {
    const broken = {
      getItem: () => {
        throw new Error('denied')
      },
      setItem: () => {
        throw new Error('denied')
      },
      removeItem: () => {
        throw new Error('denied')
      },
    }
    const sheet = createSheetHeightStorage(broken)
    expect(sheet.getHeight()).toBeNull()
    expect(sheet.getPinned()).toBe(false)
    expect(() => sheet.setHeight(300)).not.toThrow()
    expect(() => sheet.setPinned(true)).not.toThrow()
  })
})
