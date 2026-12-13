import { describe, expect, it } from 'vitest'
import { createSettingsTabStorage } from './settingsTab'

function memoryStorage() {
  const map = new Map<string, string>()
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => void map.set(key, value),
  }
}

describe('settingsTab', () => {
  it('沒有紀錄時為快捷鍵', () => {
    expect(createSettingsTabStorage(memoryStorage()).get()).toBe('shortcuts')
  })

  it('記住上次的頁籤', () => {
    const notes = memoryStorage()
    createSettingsTabStorage(notes).set('noteTypes')
    expect(createSettingsTabStorage(notes).get()).toBe('noteTypes')
    const backing = memoryStorage()
    createSettingsTabStorage(backing).set('palette')
    expect(createSettingsTabStorage(backing).get()).toBe('palette')
    const motion = memoryStorage()
    createSettingsTabStorage(motion).set('animation')
    expect(createSettingsTabStorage(motion).get()).toBe('animation')
  })

  it('紀錄不正確時為快捷鍵', () => {
    const backing = memoryStorage()
    backing.setItem('sprout-settings-tab', 'unknown')
    expect(createSettingsTabStorage(backing).get()).toBe('shortcuts')
  })

  it('瀏覽器不允許存取時為快捷鍵，寫入失敗則忽略', () => {
    const blocked = {
      getItem: () => {
        throw new Error('blocked')
      },
      setItem: () => {
        throw new Error('blocked')
      },
    }
    const tabs = createSettingsTabStorage(blocked)
    expect(() => tabs.set('palette')).not.toThrow()
    expect(tabs.get()).toBe('shortcuts')
  })
})
