import { describe, expect, it } from 'vitest'
import { createCurrentFolderOnlyStorage } from './currentFolderOnly'

describe('只顯示目前資料夾設定', () => {
  it('沒有紀錄時為關閉，寫入後讀回；無法存取時為關閉', () => {
    const data = new Map<string, string>()
    const storage = createCurrentFolderOnlyStorage({ getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v) })
    expect(storage.get()).toBe(false)
    storage.set(true)
    expect(storage.get()).toBe(true)
    const denied = createCurrentFolderOnlyStorage({
      getItem: () => {
        throw new Error('denied')
      },
      setItem: () => {
        throw new Error('denied')
      },
    })
    expect(denied.get()).toBe(false)
    expect(() => denied.set(true)).not.toThrow()
  })
})
