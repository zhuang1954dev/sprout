import { describe, expect, it, vi } from 'vitest'
import {
  clearDraft,
  commitEditing,
  currentDraft,
  focusEditor,
  focusPanelOnStart,
  indentEditing,
  openLinkEditing,
  publishDraft,
  registerEditor,
  registerFocusTarget,
  runEditingAction,
  subscribeDraft,
  toggleEditFocus,
  labelEditor,
} from './editorBridge'

describe('editorBridge', () => {
  it('clearDraft 後 currentDraft 為 null（下一個編輯不會讀到上一個的內容）', () => {
    const unregister = registerEditor({ commit: vi.fn(), indent: vi.fn(), openLink: vi.fn() })
    publishDraft([{ type: 'text', text: 'A' }], {})
    expect(currentDraft()).toEqual([{ type: 'text', text: 'A' }])
    clearDraft()
    expect(currentDraft()).toBeNull()
    unregister()
  })

  it('commitEditing 確認目前註冊的編輯器；取消註冊後不再呼叫', () => {
    const editor = { commit: vi.fn(), indent: vi.fn(), openLink: vi.fn() }
    const unregister = registerEditor(editor)
    commitEditing()
    expect(editor.commit).toHaveBeenCalledTimes(1)
    unregister()
    commitEditing()
    expect(editor.commit).toHaveBeenCalledTimes(1)
  })

  it('舊編輯器取消註冊不影響新編輯器', () => {
    const first = { commit: vi.fn(), indent: vi.fn(), openLink: vi.fn() }
    const second = { commit: vi.fn(), indent: vi.fn(), openLink: vi.fn() }
    const unregisterFirst = registerEditor(first)
    const unregisterSecond = registerEditor(second)
    unregisterFirst()
    commitEditing()
    expect(second.commit).toHaveBeenCalledTimes(1)
    expect(first.commit).not.toHaveBeenCalled()
    unregisterSecond()
  })

  it('indentEditing 交給目前註冊的編輯器；取消註冊後不再呼叫', () => {
    const editor = { commit: vi.fn(), indent: vi.fn(), openLink: vi.fn() }
    const unregister = registerEditor(editor)
    indentEditing('outdent')
    expect(editor.indent).toHaveBeenCalledWith('outdent')
    unregister()
    indentEditing('indent')
    expect(editor.indent).toHaveBeenCalledTimes(1)
    expect(editor.commit).not.toHaveBeenCalled()
  })

  it('openLinkEditing 交給目前註冊的編輯器；取消註冊後不再呼叫', () => {
    const editor = { commit: vi.fn(), indent: vi.fn(), openLink: vi.fn() }
    const unregister = registerEditor(editor)
    openLinkEditing()
    expect(editor.openLink).toHaveBeenCalledTimes(1)
    unregister()
    openLinkEditing()
    expect(editor.openLink).toHaveBeenCalledTimes(1)
    expect(editor.commit).not.toHaveBeenCalled()
  })
})

describe('編輯面板與節點', () => {
  it('縮排與連結作用在最後取得焦點的編輯器；結束編輯一律交給節點編輯器', () => {
    const node = { commit: vi.fn(), indent: vi.fn(), openLink: vi.fn() }
    const panel = { indent: vi.fn(), openLink: vi.fn() }
    const unregister = registerEditor(node)
    const release = focusEditor(panel)
    indentEditing('indent')
    openLinkEditing()
    commitEditing()
    expect(panel.indent).toHaveBeenCalledWith('indent')
    expect(panel.openLink).toHaveBeenCalledTimes(1)
    expect(node.indent).not.toHaveBeenCalled()
    expect(node.commit).toHaveBeenCalledTimes(1)
    release()
    indentEditing('outdent')
    expect(node.indent).toHaveBeenCalledWith('outdent')
    unregister()
  })

  it('runEditingAction 交給節點編輯器', () => {
    const node = { commit: vi.fn(), indent: vi.fn(), openLink: vi.fn(), run: vi.fn() }
    const unregister = registerEditor(node)
    runEditingAction('editAddChild')
    expect(node.run).toHaveBeenCalledWith('editAddChild')
    unregister()
  })

  it('publishDraft 通知所有訂閱者並附上來源；沒有編輯中時 currentDraft 為 null', () => {
    const source = {}
    const listener = vi.fn()
    const unsubscribe = subscribeDraft(listener)
    const unregister = registerEditor({ commit: vi.fn(), indent: vi.fn(), openLink: vi.fn() })
    publishDraft([{ type: 'text', text: 'a' }], source)
    expect(listener).toHaveBeenCalledWith([{ type: 'text', text: 'a' }], source)
    expect(currentDraft()).toEqual([{ type: 'text', text: 'a' }])
    unregister()
    expect(currentDraft()).toBeNull()
    unsubscribe()
  })

  const target = (selection: [number, number]) => ({ selection: () => selection, focusAt: vi.fn() })

  it('focusPanelOnStart：面板已出現時，畫面更新完成後交出焦點，游標範圍不變', async () => {
    const node = target([2, 5])
    const panel = target([0, 0])
    const off = [registerFocusTarget('node', node), registerFocusTarget('panel', panel)]
    focusPanelOnStart()
    expect(panel.focusAt).not.toHaveBeenCalled()
    await Promise.resolve()
    expect(panel.focusAt).toHaveBeenCalledWith(2, 5)
    off.forEach((f) => f())
  })

  it('focusPanelOnStart：面板還沒出現時等它註冊；結束編輯後不再交出', async () => {
    const editor = { commit: vi.fn(), indent: vi.fn(), openLink: vi.fn() }
    const unregister = registerEditor(editor)
    const node = target([3, 3])
    const offNode = registerFocusTarget('node', node)
    focusPanelOnStart()
    await Promise.resolve()
    const panel = target([0, 0])
    const offPanel = registerFocusTarget('panel', panel)
    await Promise.resolve()
    expect(panel.focusAt).toHaveBeenCalledWith(3, 3)
    offPanel()
    focusPanelOnStart()
    unregister()
    const later = target([0, 0])
    const offLater = registerFocusTarget('panel', later)
    await Promise.resolve()
    expect(later.focusAt).not.toHaveBeenCalled()
    offLater()
    offNode()
  })

  it('toggleEditFocus：在節點與面板之間移動，另一邊沒有輸入區時不動', () => {
    const node = target([1, 1])
    const panel = target([4, 6])
    const offNode = registerFocusTarget('node', node)
    toggleEditFocus('node')
    expect(node.focusAt).not.toHaveBeenCalled()
    const offPanel = registerFocusTarget('panel', panel)
    toggleEditFocus('panel')
    expect(node.focusAt).toHaveBeenCalledWith(4, 6)
    toggleEditFocus('node')
    expect(panel.focusAt).toHaveBeenCalledWith(1, 1)
    offPanel()
    offNode()
  })

  it('labelEditor：動作在編輯面板的相同位置執行；面板沒有輸入區時不動作', () => {
    const panel = { ...target([0, 0]), wrap: vi.fn() }
    const label = labelEditor({ text: () => '依據', selection: () => [0, 2], focus: vi.fn(), settle: vi.fn() })
    label.wrap?.('**')
    expect(panel.wrap).not.toHaveBeenCalled()
    const off = registerFocusTarget('panel', panel)
    label.wrap?.('**')
    expect(panel.focusAt).toHaveBeenCalledWith(0, 2)
    expect(panel.wrap).toHaveBeenCalledWith('**')
    off()
  })
})
