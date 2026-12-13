import { describe, expect, it } from 'vitest'
import {
  addBinding,
  bindingsOf,
  checkBinding,
  comboFromEvent,
  DEFAULT_SHORTCUT_SETTINGS,
  formatCombo,
  parseShortcutSettings,
  isCustomized,
  matchAction,
  removeBinding,
  resetAction,
  resetAll,
  SHORTCUTS,
} from './shortcuts'

const key = (code: string, mods: Partial<{ ctrlKey: boolean; metaKey: boolean; altKey: boolean; shiftKey: boolean }> = {}) => ({
  code,
  ctrlKey: false,
  metaKey: false,
  altKey: false,
  shiftKey: false,
  ...mods,
})

const defaults = DEFAULT_SHORTCUT_SETTINGS

describe('快捷鍵', () => {
  it('共 37 個動作，依情境分組', () => {
    expect(SHORTCUTS).toHaveLength(37)
    expect(SHORTCUTS.filter((s) => s.context === 'node')).toHaveLength(24)
    expect(SHORTCUTS.filter((s) => s.context === 'editing')).toHaveLength(11)
    expect(SHORTCUTS.filter((s) => s.context === 'formula')).toHaveLength(1)
    expect(SHORTCUTS.filter((s) => s.context === 'target')).toHaveLength(1)
  })

  it('選擇目標情境：確認目標預設 Enter，可以設定字元鍵，不和未編輯情境衝突', () => {
    expect(matchAction(defaults, 'target', 'Enter')).toBe('confirmTarget')
    expect(matchAction(defaults, 'node', 'Alt+M')).toBe('moveTo')
    expect(matchAction(defaults, 'node', 'Alt+W')).toBe('unifyWidth')
    expect(checkBinding(defaults, 'confirmTarget', 'A')).toEqual({ ok: true })
  })

  it('按鍵事件轉成組合字串，Ctrl 與 ⌘ 視為同一個鍵', () => {
    expect(comboFromEvent(key('KeyZ', { ctrlKey: true }))).toBe('Mod+Z')
    expect(comboFromEvent(key('KeyZ', { metaKey: true, shiftKey: true }))).toBe('Mod+Shift+Z')
    expect(comboFromEvent(key('Slash', { metaKey: true, altKey: true }))).toBe('Mod+Alt+Slash')
    expect(comboFromEvent(key('Digit1'))).toBe('1')
    expect(comboFromEvent(key('NumpadEnter'))).toBe('Enter')
    expect(comboFromEvent(key('ShiftLeft', { shiftKey: true }))).toBeNull()
  })

  it('依情境比對預設按鍵', () => {
    expect(matchAction(defaults, 'node', 'Tab')).toBe('addChild')
    expect(matchAction(defaults, 'node', 'F2')).toBe('startEditing')
    expect(matchAction(defaults, 'node', 'Space')).toBe('startEditing')
    expect(matchAction(defaults, 'node', 'Backspace')).toBe('deleteNode')
    expect(matchAction(defaults, 'node', 'Mod+Shift+Z')).toBe('redo')
    expect(matchAction(defaults, 'editing', 'Tab')).toBe('indent')
    expect(matchAction(defaults, 'editing', 'Mod+Enter')).toBe('finishEditing')
    expect(matchAction(defaults, 'editing', 'F6')).toBe('toggleEditFocus')
    expect(matchAction(defaults, 'formula', 'Mod+Enter')).toBe('addFormula')
    expect(matchAction(defaults, 'node', 'Shift+Tab')).toBeUndefined()
  })

  it('加入按鍵後立即生效，可以有多組', () => {
    const { settings, check } = addBinding(defaults, 'addChild', 'Mod+Enter', 5)
    expect(check).toEqual({ ok: true })
    expect(bindingsOf(settings, 'addChild')).toEqual(['Tab', 'Mod+Enter'])
    expect(matchAction(settings, 'node', 'Mod+Enter')).toBe('addChild')
    expect(settings.updatedAt).toBe(5)
    expect(isCustomized(settings, 'addChild')).toBe(true)
  })

  it('同情境已被使用時拒絕，不同情境可以共用', () => {
    expect(checkBinding(defaults, 'addChild', 'Enter')).toEqual({ ok: false, reason: 'conflict', action: 'addSibling' })
    expect(checkBinding(defaults, 'addChild', 'Mod+K')).toEqual({ ok: true })
    const { settings } = addBinding(defaults, 'addChild', 'Enter', 1)
    expect(settings).toBe(defaults)
  })

  it('Esc 與 Ctrl/⌘+C／X／V 不能設定', () => {
    expect(checkBinding(defaults, 'undo', 'Escape')).toEqual({ ok: false, reason: 'reserved' })
    expect(checkBinding(defaults, 'undo', 'Mod+C')).toEqual({ ok: false, reason: 'reserved' })
    expect(checkBinding(defaults, 'insertLink', 'Mod+V')).toEqual({ ok: false, reason: 'reserved' })
  })

  it('編輯中與公式小視窗不能設定不加 Ctrl/⌘ 或 Alt 的字元鍵', () => {
    expect(checkBinding(defaults, 'insertLink', 'A')).toEqual({ ok: false, reason: 'typing' })
    expect(checkBinding(defaults, 'insertLink', 'Shift+A')).toEqual({ ok: false, reason: 'typing' })
    expect(checkBinding(defaults, 'addFormula', 'Space')).toEqual({ ok: false, reason: 'typing' })
    expect(checkBinding(defaults, 'insertLink', 'Alt+A')).toEqual({ ok: true })
    expect(checkBinding(defaults, 'finishEditing', 'Shift+Enter')).toEqual({ ok: true })
    expect(checkBinding(defaults, 'addChild', 'A')).toEqual({ ok: true })
  })

  it('編輯中的新增與移動預設沒有按鍵，可以設定', () => {
    expect(bindingsOf(defaults, 'editAddChild')).toEqual([])
    expect(isCustomized(defaults, 'editMoveUp')).toBe(false)
    const { settings } = addBinding(defaults, 'editAddSibling', 'Alt+Enter', 1)
    expect(matchAction(settings, 'editing', 'Alt+Enter')).toBe('editAddSibling')
    expect(checkBinding(defaults, 'editAddChild', 'Tab')).toEqual({ ok: false, reason: 'conflict', action: 'indent' })
  })

  it('已有的按鍵不重複加入', () => {
    expect(checkBinding(defaults, 'addChild', 'Tab')).toEqual({ ok: false, reason: 'duplicate' })
  })

  it('移除全部按鍵後沒有快捷鍵', () => {
    const settings = removeBinding(defaults, 'insertLink', 'Mod+K', 2)
    expect(bindingsOf(settings, 'insertLink')).toEqual([])
    expect(matchAction(settings, 'editing', 'Mod+K')).toBeUndefined()
  })

  it('改回與預設相同時不算修改', () => {
    const removed = removeBinding(defaults, 'deleteNode', 'Backspace', 2)
    const { settings } = addBinding(removed, 'deleteNode', 'Backspace', 3)
    expect(settings.bindings).toEqual({})
    expect(isCustomized(settings, 'deleteNode')).toBe(false)
  })

  it('單項與全部恢復預設', () => {
    let settings = removeBinding(defaults, 'undo', 'Mod+Z', 1)
    settings = removeBinding(settings, 'redo', 'Mod+Shift+Z', 2)
    settings = resetAction(settings, 'undo', 3)
    expect(bindingsOf(settings, 'undo')).toEqual(['Mod+Z'])
    expect(bindingsOf(settings, 'redo')).toEqual([])
    expect(resetAll(4)).toEqual({ bindings: {}, updatedAt: 4 })
  })

  it('驗證雲端資料：格式不符回傳 undefined，略過未知動作與非字串按鍵', () => {
    expect(parseShortcutSettings(null)).toBeUndefined()
    expect(parseShortcutSettings({ bindings: {}, updatedAt: 'x' })).toBeUndefined()
    expect(parseShortcutSettings({ updatedAt: 1 })).toBeUndefined()
    expect(
      parseShortcutSettings({ bindings: { undo: ['Mod+Y', 3], unknown: ['A'], redo: 'Mod+Y' }, updatedAt: 5 }),
    ).toEqual({ bindings: { undo: ['Mod+Y'] }, updatedAt: 5 })
  })

  it('顯示文字依平台', () => {
    expect(formatCombo('Mod+Shift+Z', true)).toBe('⌘⇧Z')
    expect(formatCombo('Mod+Shift+Z', false)).toBe('Ctrl+Shift+Z')
    expect(formatCombo('Alt+ArrowUp', false)).toBe('Alt+↑')
    expect(formatCombo('Mod+Slash', true)).toBe('⌘/')
  })
})
