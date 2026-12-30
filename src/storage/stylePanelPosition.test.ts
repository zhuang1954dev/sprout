import { describe, expect, it } from 'vitest'
import { createStylePanelPositionStorage } from './stylePanelPosition'

function memory(initial?: string) {
  let value = initial ?? null
  return { getItem: () => value, setItem: (_: string, next: string) => void (value = next) }
}

describe('stylePanelPosition', () => {
  it('第一次使用或紀錄不正確時為節點旁邊', () => {
    expect(createStylePanelPositionStorage(memory()).get()).toBe('beside')
    expect(createStylePanelPositionStorage(memory('x')).get()).toBe('beside')
  })

  it('記住選過的位置', () => {
    const storage = createStylePanelPositionStorage(memory())
    storage.set('right')
    expect(storage.get()).toBe('right')
    storage.set('beside')
    expect(storage.get()).toBe('beside')
  })

  it('瀏覽器不允許存取時使用預設，不拋出錯誤', () => {
    const fail = () => {
      throw new Error('denied')
    }
    const storage = createStylePanelPositionStorage({ getItem: fail, setItem: fail })
    expect(() => storage.set('right')).not.toThrow()
    expect(storage.get()).toBe('beside')
  })
})
