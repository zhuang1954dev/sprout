import { describe, expect, it } from 'vitest'
import { DEFAULT_SORT } from '../core/fileList'
import { createFileSortStorage } from './fileSort'

function memory() {
  const data = new Map<string, string>()
  return { getItem: (key: string) => data.get(key) ?? null, setItem: (key: string, value: string) => void data.set(key, value) }
}

describe('檔案列表排序設定', () => {
  it('沒有紀錄時為更新時間由新到舊，寫入後讀回', () => {
    const storage = createFileSortStorage(memory())
    expect(storage.get()).toEqual(DEFAULT_SORT)
    storage.set({ key: 'name', order: 'asc' })
    expect(storage.get()).toEqual({ key: 'name', order: 'asc' })
  })

  it('紀錄不正確時為預設排序', () => {
    const data = memory()
    data.setItem('sprout-file-sort', '{"key":"size","order":"asc"}')
    expect(createFileSortStorage(data).get()).toEqual(DEFAULT_SORT)
    data.setItem('sprout-file-sort', '{oops')
    expect(createFileSortStorage(data).get()).toEqual(DEFAULT_SORT)
  })
})
