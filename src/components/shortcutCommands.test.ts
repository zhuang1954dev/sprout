import { describe, expect, it } from 'vitest'
import { registerShortcutCommand, runShortcutCommand } from './shortcutCommands'

describe('快捷鍵動作註冊', () => {
  it('執行已註冊的動作；沒有註冊時回傳 false', () => {
    let count = 0
    const unregister = registerShortcutCommand('toggleStylePanel', () => {
      count++
    })
    expect(runShortcutCommand('toggleStylePanel')).toBe(true)
    expect(count).toBe(1)
    unregister()
    expect(runShortcutCommand('toggleStylePanel')).toBe(false)
    expect(count).toBe(1)
  })

  it('動作回傳 false 表示沒有作用', () => {
    const unregister = registerShortcutCommand('insertFormula', () => false)
    expect(runShortcutCommand('insertFormula')).toBe(false)
    unregister()
  })

  it('取消註冊只移除自己，不影響之後註冊的函式', () => {
    const first = registerShortcutCommand('toggleTagPanel', () => {})
    let second = 0
    const unregisterSecond = registerShortcutCommand('toggleTagPanel', () => {
      second++
    })
    first()
    expect(runShortcutCommand('toggleTagPanel')).toBe(true)
    expect(second).toBe(1)
    unregisterSecond()
  })
})
