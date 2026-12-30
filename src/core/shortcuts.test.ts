import { describe, expect, it } from 'vitest'
import {
  addBinding,
  bindingsOf,
  CATEGORY_LABELS,
  CONTEXT_LABELS,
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
  SHORTCUT_CATEGORIES,
  SHORTCUTS,
} from './shortcuts'
import spec from '../../docs/specs/shortcuts.md?raw'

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
  it('類別依序為節點、選取與檢視、備註、編輯文字、一般', () => {
    expect(SHORTCUT_CATEGORIES.map((c) => CATEGORY_LABELS[c])).toEqual(['節點', '選取與檢視', '收合', '編輯文字', '一般'])
  })

  it('每個動作都屬於一個類別', () => {
    const byCategory = Object.fromEntries(
      SHORTCUT_CATEGORIES.map((c) => [c, SHORTCUTS.filter((s) => s.category === c).map((s) => s.label)]),
    )
    expect(byCategory).toEqual({
      node: [
        '進入編輯',
        '新增子節點',
        '新增同層節點',
        '刪除節點',
        '上移',
        '下移',
        '搬到…',
        '統一寬度',
        '恢復自動寬度',
        '新增關聯線',
        '開啟／關閉樣式面板',
        '樣式面板顯示在節點旁邊',
        '樣式面板固定在右側',
        '貼標籤',
        '插入公式',
        '插入圖片',
        '新增子節點',
        '新增同層節點',
        '上移',
        '下移',
        '刪除節點',
        '確認目標',
      ],
      view: ['選取上方節點', '選取下方節點', '選取左方節點', '選取右方節點', '搜尋', '切換心智圖／邏輯圖', '置中', '放大', '縮小', '依標籤篩選'],
      notes: [
        '收合／展開',
        '全部展開／全部收合',
        '展開／收合子節點及其備註',
        '展開／收合全部子節點及其備註',
        '顯示／隱藏備註',
        '全部展開備註',
        '全部收起備註',
        '顯示／隱藏備註',
      ],
      text: ['結束編輯', '換行', '增加縮排', '減少縮排', '插入連結', '以下轉為備註', '段落轉為備註', '該行轉為備註', '轉為表格', '切換焦點', '粗體', '斜體', '刪除線', '程式碼', '程式碼區塊', '靠左對齊', '置中對齊', '靠右對齊', '開啟／關閉樣式面板', '顯示原始碼', '顯示渲染結果', '顯示原始碼與渲染結果', '編輯面板固定在右側', '編輯面板固定在左側', '編輯面板固定在下方', '編輯面板浮動',
        '放大／縮回',
        '插入備註',
        '開啟轉為選單',
        '開啟備註類型選單',
        '開啟顯示模式選單',
        '開啟面板位置選單',
        '上一項',
        '下一項',
        '執行', '插入公式', '切換行內／區塊', '選取指令', '上一個', '下一個', '跳到下一格'],
      general: ['上一步', '下一步', '收合／展開側欄', '所有檔案', '新增檔案', '新增畫布', '匯入檔案', '篩選與排序檔案', '只顯示目前資料夾', '切換帳號', '整理標籤', '開啟設定', '上一步', '下一步'],
    })
  })

  it('共 95 個動作，依情境分組', () => {
    expect(SHORTCUTS).toHaveLength(95)
    expect(SHORTCUTS.filter((s) => s.context === 'node')).toHaveLength(45)
    expect(SHORTCUTS.filter((s) => s.context === 'editing')).toHaveLength(40)
    expect(SHORTCUTS.filter((s) => s.context === 'formula')).toHaveLength(2)
    expect(SHORTCUTS.filter((s) => s.context === 'editMenu')).toHaveLength(3)
    expect(SHORTCUTS.filter((s) => s.context === 'completion')).toHaveLength(3)
    expect(SHORTCUTS.filter((s) => s.context === 'template')).toHaveLength(1)
    expect(SHORTCUTS.filter((s) => s.context === 'target')).toHaveLength(1)
  })

  it('公式小視窗情境的動作名稱為「插入公式」', () => {
    expect(SHORTCUTS.find((s) => s.action === 'addFormula')?.label).toBe('插入公式')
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
    expect(matchAction(defaults, 'completion', 'Enter')).toBe('acceptCompletion')
    expect(matchAction(defaults, 'completion', 'Tab')).toBe('acceptCompletion')
    expect(matchAction(defaults, 'template', 'Tab')).toBe('nextSlot')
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
    expect(checkBinding(defaults, 'nextSlot', 'A')).toEqual({ ok: false, reason: 'typing' })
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

/** 規格的按鍵寫法轉成程式寫法，例如 `Ctrl/⌘+Alt+/` → `Mod+Alt+Slash`、`↑` → `ArrowUp` */
const SPEC_KEYS: Record<string, string> = {
  'Ctrl/⌘': 'Mod',
  '↑': 'ArrowUp',
  '↓': 'ArrowDown',
  '←': 'ArrowLeft',
  '→': 'ArrowRight',
  空白鍵: 'Space',
  '/': 'Slash',
}

function specCombos(cell: string): string[] {
  if (cell === '無') return []
  return cell.split('、').map((combo) => combo.split('+').map((part) => SPEC_KEYS[part] ?? part).join('+'))
}

/** 讀取 shortcuts.md 的預設按鍵表；空白的小分類、情境欄同上一列 */
function specRows() {
  const lines = spec.split('\n')
  const start = lines.findIndex((line) => line.startsWith('| 小分類 | 情境 | 動作 | 預設按鍵 |'))
  const rows: { tab: string; context: string; label: string; defaults: string[] }[] = []
  let tab = ''
  let context = ''
  for (const line of lines.slice(start + 2)) {
    if (!line.startsWith('|')) break
    const [t, c, label, keys] = line.slice(1, -1).split('|').map((cell) => cell.trim())
    tab = t || tab
    context = c || context
    rows.push({ tab, context, label, defaults: specCombos(keys) })
  }
  return rows
}

describe('shortcuts.md 預設按鍵表', () => {
  it('與 SHORTCUTS 的小分類、情境、名稱、預設按鍵一致', () => {
    const fromCode = SHORTCUTS.map((s) => ({
      tab: CATEGORY_LABELS[s.category],
      context: CONTEXT_LABELS[s.context],
      label: s.label,
      defaults: s.defaults,
    }))
    const rowKey = (r: { tab: string; context: string; label: string }) => `${r.tab}｜${r.context}｜${r.label}`
    const sort = <T extends { tab: string; context: string; label: string }>(rows: T[]) => [...rows].sort((a, b) => rowKey(a).localeCompare(rowKey(b)))
    expect(sort(specRows())).toEqual(sort(fromCode))
  })
})
