import { describe, expect, it } from 'vitest'
import { createSettingsPositionStorage } from './settingsPosition'

function memoryStorage() {
  const map = new Map<string, string>()
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => void map.set(key, value),
  }
}

describe('settingsPosition', () => {
  it('沒有紀錄時為最上面的「畫面」', () => {
    expect(createSettingsPositionStorage(memoryStorage()).get()).toBe('view')
  })

  it('記住上次看的段落，快捷鍵段記到小分類', () => {
    const notes = memoryStorage()
    createSettingsPositionStorage(notes).set('noteTypes')
    expect(createSettingsPositionStorage(notes).get()).toBe('noteTypes')
    const backing = memoryStorage()
    createSettingsPositionStorage(backing).set('palette')
    expect(createSettingsPositionStorage(backing).get()).toBe('palette')
    const keys = memoryStorage()
    createSettingsPositionStorage(keys).set('shortcuts.notes')
    expect(createSettingsPositionStorage(keys).get()).toBe('shortcuts.notes')
  })

  it('紀錄不正確時為最上面的「畫面」', () => {
    const backing = memoryStorage()
    backing.setItem('sprout-settings-position', 'unknown')
    expect(createSettingsPositionStorage(backing).get()).toBe('view')
  })

  it('瀏覽器不允許存取時為最上面的「畫面」，寫入失敗則忽略', () => {
    const blocked = {
      getItem: () => {
        throw new Error('blocked')
      },
      setItem: () => {
        throw new Error('blocked')
      },
    }
    const position = createSettingsPositionStorage(blocked)
    expect(() => position.set('palette')).not.toThrow()
    expect(position.get()).toBe('view')
  })
})
