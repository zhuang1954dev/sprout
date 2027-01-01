/** 快捷鍵作用的情境：未編輯（已選取節點）、編輯中、編輯面板的選項展開時、LaTeX 自動完成清單出現時、游標在插入的公式範本內、選擇目標（搬到…、統一寬度之後） */
export type ShortcutContext = 'node' | 'editing' | 'editMenu' | 'completion' | 'template' | 'target'

export type ShortcutAction =
  | 'startEditing'
  | 'addChild'
  | 'addSibling'
  | 'deleteNode'
  | 'moveUp'
  | 'moveDown'
  | 'selectUp'
  | 'selectDown'
  | 'selectLeft'
  | 'selectRight'
  | 'moveTo'
  | 'unifyWidth'
  | 'resetWidth'
  | 'toggleCollapsed'
  | 'toggleAllCollapsed'
  | 'addRelation'
  | 'toggleNoteShown'
  | 'toggleSubtreeExpanded'
  | 'toggleSubtreeAllExpanded'
  | 'showAllNotes'
  | 'hideAllNotes'
  | 'undo'
  | 'redo'
  | 'search'
  | 'finishEditing'
  | 'editUndo'
  | 'editRedo'
  | 'newLine'
  | 'indent'
  | 'outdent'
  | 'insertLink'
  | 'linkNode'
  | 'convertNoteBelow'
  | 'convertNoteParagraph'
  | 'convertNoteLine'
  | 'convertTable'
  | 'editAddChild'
  | 'editAddSibling'
  | 'editMoveUp'
  | 'editMoveDown'
  | 'editDeleteNode'
  | 'toggleEditFocus'
  | 'toggleFormulaDisplay'
  | 'acceptCompletion'
  | 'previousCompletion'
  | 'nextCompletion'
  | 'nextSlot'
  | 'toggleStylePanel'
  | 'styleBeside'
  | 'styleRight'
  | 'tagNode'
  | 'editToolbar'
  | 'manageTags'
  | 'insertFormula'
  | 'insertImage'
  | 'toggleLayout'
  | 'centerView'
  | 'zoomIn'
  | 'zoomOut'
  | 'tagFilter'
  | 'openFileList'
  | 'renameFile'
  | 'renameCanvas'
  | 'centerNode'
  | 'editLock'
  | 'newFile'
  | 'newCanvas'
  | 'importFile'
  | 'fileFilter'
  | 'currentFolderOnly'
  | 'allFiles'
  | 'switchAccount'
  | 'openSettings'
  | 'bold'
  | 'italic'
  | 'strike'
  | 'code'
  | 'codeBlock'
  | 'alignLeft'
  | 'alignCenter'
  | 'alignRight'
  | 'toggleNodeStyle'
  | 'showSource'
  | 'showRender'
  | 'showSideBySide'
  | 'showStacked'
  | 'editBesideRight'
  | 'editBesideBelow'
  | 'dockEditRight'
  | 'dockEditLeft'
  | 'dockEditBottom'
  | 'floatEdit'
  | 'toggleEditingNoteShown'
  | 'insertNote'
  | 'openConvertMenu'
  | 'openNoteTypeMenu'
  | 'openEditWayMenu'
  | 'toggleFunctionBar'
  | 'toggleMaximized'
  | 'maximizePanel'
  | 'toggleMarkdown'
  | 'editToggleMarkdown'
  | 'previousOption'
  | 'nextOption'
  | 'runOption'
  | 'confirmTarget'

/** 快捷鍵設定的類別（設定頁的小分類） */
export type ShortcutCategory = 'node' | 'view' | 'notes' | 'text' | 'general'

/** 類別的順序 */
export const SHORTCUT_CATEGORIES: readonly ShortcutCategory[] = ['node', 'view', 'notes', 'text', 'general']

export const CATEGORY_LABELS: Record<ShortcutCategory, string> = {
  node: '節點',
  view: '選取與檢視',
  notes: '收合',
  text: '編輯文字',
  general: '一般',
}

export interface ShortcutDefinition {
  action: ShortcutAction
  context: ShortcutContext
  category: ShortcutCategory
  label: string
  defaults: string[]
  /** 手機沒有這個功能，快捷鍵設定不列出 */
  desktopOnly?: boolean
}

/**
 * 按鍵組合字串：修飾鍵依 Mod、Alt、Shift 順序以 + 連接，最後是按鍵名稱，例如 `Mod+Shift+Z`。
 * Mod 代表 Ctrl 或 ⌘；按鍵名稱取自 KeyboardEvent.code（字母、數字去掉前綴）。
 */
export const SHORTCUTS: ShortcutDefinition[] = [
  { action: 'startEditing', context: 'node', category: 'node', label: '進入編輯', defaults: ['F2', 'Space'] },
  { action: 'addChild', context: 'node', category: 'node', label: '新增子節點', defaults: ['Tab'] },
  { action: 'addSibling', context: 'node', category: 'node', label: '新增同層節點', defaults: ['Enter'] },
  { action: 'deleteNode', context: 'node', category: 'node', label: '刪除節點', defaults: ['Delete', 'Backspace'] },
  { action: 'moveUp', context: 'node', category: 'node', label: '上移', defaults: ['Alt+ArrowUp'] },
  { action: 'moveDown', context: 'node', category: 'node', label: '下移', defaults: ['Alt+ArrowDown'] },
  { action: 'selectUp', context: 'node', category: 'view', label: '選取上方節點', defaults: ['ArrowUp'] },
  { action: 'selectDown', context: 'node', category: 'view', label: '選取下方節點', defaults: ['ArrowDown'] },
  { action: 'selectLeft', context: 'node', category: 'view', label: '選取左方節點', defaults: ['ArrowLeft'] },
  { action: 'selectRight', context: 'node', category: 'view', label: '選取右方節點', defaults: ['ArrowRight'] },
  { action: 'moveTo', context: 'node', category: 'node', label: '搬到…', defaults: ['Alt+M'] },
  { action: 'unifyWidth', context: 'node', category: 'node', label: '統一寬度', defaults: ['Alt+W'] },
  { action: 'resetWidth', context: 'node', category: 'node', label: '恢復自動寬度', defaults: [] },
  { action: 'toggleCollapsed', context: 'node', category: 'notes', label: '收合／展開', defaults: ['Mod+Slash'] },
  { action: 'toggleAllCollapsed', context: 'node', category: 'notes', label: '全部展開／全部收合', defaults: ['Mod+Alt+Slash'] },
  { action: 'addRelation', context: 'node', category: 'node', label: '新增關聯線', defaults: ['Alt+L'] },
  { action: 'toggleStylePanel', context: 'node', category: 'node', label: '開啟／關閉樣式面板', defaults: [] },
  { action: 'styleBeside', context: 'node', category: 'node', label: '樣式面板顯示在節點旁邊', defaults: [] },
  { action: 'styleRight', context: 'node', category: 'node', label: '樣式面板固定在右側', defaults: [] },
  { action: 'tagNode', context: 'node', category: 'node', label: '貼標籤', defaults: [] },
  { action: 'editToolbar', context: 'node', category: 'node', label: '編輯工具列', defaults: [] },
  { action: 'insertFormula', context: 'node', category: 'node', label: '插入公式', defaults: [] },
  { action: 'insertImage', context: 'node', category: 'node', label: '插入圖片', defaults: [] },
  { action: 'toggleSubtreeExpanded', context: 'node', category: 'notes', label: '展開／收合子節點及其備註', defaults: [] },
  { action: 'toggleSubtreeAllExpanded', context: 'node', category: 'notes', label: '展開／收合全部子節點及其備註', defaults: [] },
  { action: 'toggleNoteShown', context: 'node', category: 'notes', label: '顯示／隱藏備註', defaults: [] },
  { action: 'showAllNotes', context: 'node', category: 'notes', label: '全部展開備註', defaults: [] },
  { action: 'hideAllNotes', context: 'node', category: 'notes', label: '全部收起備註', defaults: [] },
  { action: 'undo', context: 'node', category: 'general', label: '上一步', defaults: ['Mod+Z'] },
  { action: 'redo', context: 'node', category: 'general', label: '下一步', defaults: ['Mod+Shift+Z'] },
  { action: 'allFiles', context: 'node', category: 'general', label: '所有檔案', defaults: [] },
  { action: 'openFileList', context: 'node', category: 'general', label: '展開檔案與畫布清單', defaults: [] },
  { action: 'renameFile', context: 'node', category: 'general', label: '修改檔名', defaults: [] },
  { action: 'renameCanvas', context: 'node', category: 'general', label: '修改畫布名稱', defaults: [] },
  { action: 'newFile', context: 'node', category: 'general', label: '新增檔案', defaults: [] },
  { action: 'newCanvas', context: 'node', category: 'general', label: '新增畫布', defaults: [] },
  { action: 'importFile', context: 'node', category: 'general', label: '匯入檔案', defaults: [] },
  { action: 'fileFilter', context: 'node', category: 'general', label: '篩選與排序檔案', defaults: [] },
  { action: 'currentFolderOnly', context: 'node', category: 'general', label: '只顯示目前資料夾', defaults: [] },
  { action: 'switchAccount', context: 'node', category: 'general', label: '切換帳號', defaults: [] },
  { action: 'manageTags', context: 'node', category: 'general', label: '整理標籤', defaults: [] },
  { action: 'openSettings', context: 'node', category: 'general', label: '開啟設定', defaults: [] },
  { action: 'search', context: 'node', category: 'view', label: '搜尋', defaults: ['Mod+F'] },
  { action: 'toggleLayout', context: 'node', category: 'view', label: '切換心智圖／邏輯圖', defaults: [] },
  { action: 'centerView', context: 'node', category: 'view', label: '畫面置中', defaults: [] },
  { action: 'centerNode', context: 'node', category: 'view', label: '節點置中', defaults: [] },
  { action: 'editLock', context: 'node', category: 'view', label: '編輯時節點置中', defaults: [], desktopOnly: true },
  { action: 'zoomIn', context: 'node', category: 'view', label: '放大', defaults: [] },
  { action: 'zoomOut', context: 'node', category: 'view', label: '縮小', defaults: [] },
  { action: 'tagFilter', context: 'node', category: 'view', label: '依標籤篩選', defaults: [] },
  { action: 'toggleMarkdown', context: 'node', category: 'view', label: '開啟／關閉 Markdown', defaults: [] },
  { action: 'maximizePanel', context: 'node', category: 'view', label: '放大／縮回', defaults: [] },
  { action: 'finishEditing', context: 'editing', category: 'text', label: '結束編輯', defaults: ['Mod+Enter'] },
  { action: 'newLine', context: 'editing', category: 'text', label: '換行', defaults: ['Enter'] },
  { action: 'indent', context: 'editing', category: 'text', label: '增加縮排', defaults: ['Tab'] },
  { action: 'outdent', context: 'editing', category: 'text', label: '減少縮排', defaults: ['Shift+Tab'] },
  { action: 'insertLink', context: 'editing', category: 'text', label: '插入網址', defaults: ['Mod+K'] },
  { action: 'linkNode', context: 'editing', category: 'text', label: '連結節點', defaults: [] },
  { action: 'convertNoteBelow', context: 'editing', category: 'text', label: '以下轉為備註', defaults: [] },
  { action: 'convertNoteParagraph', context: 'editing', category: 'text', label: '段落轉為備註', defaults: [] },
  { action: 'convertNoteLine', context: 'editing', category: 'text', label: '該行轉為備註', defaults: [] },
  { action: 'convertTable', context: 'editing', category: 'text', label: '轉為表格', defaults: [] },
  { action: 'editAddChild', context: 'editing', category: 'node', label: '新增子節點', defaults: [] },
  { action: 'editAddSibling', context: 'editing', category: 'node', label: '新增同層節點', defaults: [] },
  { action: 'editMoveUp', context: 'editing', category: 'node', label: '上移', defaults: [] },
  { action: 'editMoveDown', context: 'editing', category: 'node', label: '下移', defaults: [] },
  { action: 'editDeleteNode', context: 'editing', category: 'node', label: '刪除節點', defaults: [] },
  { action: 'toggleEditFocus', context: 'editing', category: 'text', label: '切換焦點', defaults: ['F6'] },
  { action: 'bold', context: 'editing', category: 'text', label: '粗體', defaults: ['Mod+B'] },
  { action: 'italic', context: 'editing', category: 'text', label: '斜體', defaults: ['Mod+I'] },
  { action: 'strike', context: 'editing', category: 'text', label: '刪除線', defaults: [] },
  { action: 'code', context: 'editing', category: 'text', label: '程式碼', defaults: [] },
  { action: 'codeBlock', context: 'editing', category: 'text', label: '程式碼區塊', defaults: [] },
  { action: 'alignLeft', context: 'editing', category: 'text', label: '靠左對齊', defaults: [] },
  { action: 'alignCenter', context: 'editing', category: 'text', label: '置中對齊', defaults: [] },
  { action: 'alignRight', context: 'editing', category: 'text', label: '靠右對齊', defaults: [] },
  { action: 'toggleNodeStyle', context: 'editing', category: 'text', label: '開啟／關閉樣式面板', defaults: [] },
  { action: 'showSource', context: 'editing', category: 'text', label: '顯示原始碼', defaults: [] },
  { action: 'showRender', context: 'editing', category: 'text', label: '顯示渲染結果', defaults: [] },
  { action: 'showSideBySide', context: 'editing', category: 'text', label: '左右顯示原始碼與渲染結果', defaults: [] },
  { action: 'showStacked', context: 'editing', category: 'text', label: '上下顯示原始碼與渲染結果', defaults: [] },
  { action: 'editBesideRight', context: 'editing', category: 'text', label: '編輯面板在節點右邊', defaults: [] },
  { action: 'editBesideBelow', context: 'editing', category: 'text', label: '編輯面板在節點下方', defaults: [] },
  { action: 'dockEditRight', context: 'editing', category: 'text', label: '編輯面板固定在右側', defaults: [] },
  { action: 'dockEditLeft', context: 'editing', category: 'text', label: '編輯面板固定在左側', defaults: [] },
  { action: 'dockEditBottom', context: 'editing', category: 'text', label: '編輯面板固定在下方', defaults: [] },
  { action: 'floatEdit', context: 'editing', category: 'text', label: '編輯面板浮動', defaults: [] },
  { action: 'toggleMaximized', context: 'editing', category: 'text', label: '放大／縮回', defaults: [] },
  { action: 'editToggleMarkdown', context: 'editing', category: 'text', label: '開啟／關閉 Markdown', defaults: [] },
  { action: 'insertNote', context: 'editing', category: 'text', label: '插入備註', defaults: [] },
  { action: 'openConvertMenu', context: 'editing', category: 'text', label: '開啟轉為選單', defaults: [] },
  { action: 'openNoteTypeMenu', context: 'editing', category: 'text', label: '開啟備註類型選單', defaults: [] },
  { action: 'openEditWayMenu', context: 'editing', category: 'text', label: '開啟編輯方式選單', defaults: [] },
  { action: 'toggleFunctionBar', context: 'editing', category: 'text', label: '顯示／隱藏功能列', defaults: [] },
  { action: 'toggleEditingNoteShown', context: 'editing', category: 'notes', label: '顯示／隱藏備註', defaults: [] },
  { action: 'editUndo', context: 'editing', category: 'general', label: '上一步', defaults: ['Mod+Z'] },
  { action: 'editRedo', context: 'editing', category: 'general', label: '下一步', defaults: ['Mod+Shift+Z'] },
  { action: 'toggleFormulaDisplay', context: 'editing', category: 'text', label: '切換行內／區塊', defaults: [] },
  { action: 'previousOption', context: 'editMenu', category: 'text', label: '上一項', defaults: ['ArrowUp'] },
  { action: 'nextOption', context: 'editMenu', category: 'text', label: '下一項', defaults: ['ArrowDown'] },
  { action: 'runOption', context: 'editMenu', category: 'text', label: '執行', defaults: ['Enter'] },
  { action: 'acceptCompletion', context: 'completion', category: 'text', label: '選取指令', defaults: ['Enter', 'Tab'] },
  { action: 'previousCompletion', context: 'completion', category: 'text', label: '上一個', defaults: ['ArrowUp'] },
  { action: 'nextCompletion', context: 'completion', category: 'text', label: '下一個', defaults: ['ArrowDown'] },
  { action: 'nextSlot', context: 'template', category: 'text', label: '跳到下一格', defaults: ['Tab'] },
  { action: 'confirmTarget', context: 'target', category: 'node', label: '確認目標', defaults: ['Enter'] },
]

export const CONTEXT_LABELS: Record<ShortcutContext, string> = {
  node: '未編輯（已選取節點）',
  editing: '編輯中',
  editMenu: '選單',
  completion: '自動完成清單',
  template: '公式範本',
  target: '選擇目標（搬到…、統一寬度之後）',
}

/** 使用者的設定：只存改過的動作，其餘使用預設 */
export interface ShortcutSettings {
  bindings: Partial<Record<ShortcutAction, string[]>>
  updatedAt: number
}

export const DEFAULT_SHORTCUT_SETTINGS: ShortcutSettings = { bindings: {}, updatedAt: 0 }

/** 驗證外部資料（雲端）；格式不符時回傳 undefined，未知的動作與非字串按鍵略過 */
export function parseShortcutSettings(value: unknown): ShortcutSettings | undefined {
  if (typeof value !== 'object' || value === null) return undefined
  const { bindings, updatedAt } = value as Record<string, unknown>
  if (typeof updatedAt !== 'number' || !Number.isFinite(updatedAt)) return undefined
  if (typeof bindings !== 'object' || bindings === null) return undefined
  const result: ShortcutSettings['bindings'] = {}
  for (const { action } of SHORTCUTS) {
    if (!Object.hasOwn(bindings, action)) continue
    const combos = (bindings as Record<string, unknown>)[action]
    if (Array.isArray(combos)) result[action] = combos.filter((c): c is string => typeof c === 'string')
  }
  return { bindings: result, updatedAt }
}

export interface KeyInput {
  code: string
  ctrlKey: boolean
  metaKey: boolean
  altKey: boolean
  shiftKey: boolean
}

const MODIFIER_CODES = new Set([
  'ControlLeft',
  'ControlRight',
  'MetaLeft',
  'MetaRight',
  'AltLeft',
  'AltRight',
  'ShiftLeft',
  'ShiftRight',
  'CapsLock',
  'Fn',
])

const RESERVED = new Set(['Mod+C', 'Mod+X', 'Mod+V'])

/** 打字時作用的情境：不接受會輸入字元的按鍵 */
const TYPING_CONTEXTS: ReadonlySet<ShortcutContext> = new Set(['editing', 'editMenu', 'completion', 'template'])

/** 不會輸入字元的按鍵：打字時作用的情境可以不加修飾鍵 */
const NON_CHARACTER = /^(Enter|Tab|Backspace|Delete|Escape|Arrow(Up|Down|Left|Right)|Home|End|PageUp|PageDown|Insert|F\d{1,2})$/

function keyName(code: string): string {
  if (/^Key[A-Z]$/.test(code)) return code.slice(3)
  if (/^Digit\d$/.test(code)) return code.slice(5)
  if (code === 'NumpadEnter') return 'Enter'
  return code
}

/** 只按下修飾鍵或沒有 code 時回傳 null */
export function comboFromEvent(e: KeyInput): string | null {
  if (!e.code || MODIFIER_CODES.has(e.code)) return null
  const parts: string[] = []
  if (e.ctrlKey || e.metaKey) parts.push('Mod')
  if (e.altKey) parts.push('Alt')
  if (e.shiftKey) parts.push('Shift')
  parts.push(keyName(e.code))
  return parts.join('+')
}

export function definitionOf(action: ShortcutAction): ShortcutDefinition {
  return SHORTCUTS.find((s) => s.action === action)!
}

export function bindingsOf(settings: ShortcutSettings, action: ShortcutAction): string[] {
  return settings.bindings[action] ?? definitionOf(action).defaults
}

export function isCustomized(settings: ShortcutSettings, action: ShortcutAction): boolean {
  const current = bindingsOf(settings, action)
  const defaults = definitionOf(action).defaults
  return current.length !== defaults.length || current.some((combo, i) => combo !== defaults[i])
}

/** 找出情境中綁定此按鍵組合的動作 */
export function matchAction(settings: ShortcutSettings, context: ShortcutContext, combo: string | null): ShortcutAction | undefined {
  if (combo === null) return undefined
  return SHORTCUTS.find((s) => s.context === context && bindingsOf(settings, s.action).includes(combo))?.action
}

export type BindingCheck =
  | { ok: true }
  | { ok: false; reason: 'duplicate' | 'reserved' | 'typing' }
  | { ok: false; reason: 'conflict'; action: ShortcutAction }

export function checkBinding(settings: ShortcutSettings, action: ShortcutAction, combo: string): BindingCheck {
  const { context } = definitionOf(action)
  if (bindingsOf(settings, action).includes(combo)) return { ok: false, reason: 'duplicate' }
  const key = combo.split('+').pop()!
  if (RESERVED.has(combo) || key === 'Escape') return { ok: false, reason: 'reserved' }
  const hasModifier = combo.startsWith('Mod+') || combo.includes('Alt+')
  if (TYPING_CONTEXTS.has(context) && !hasModifier && !NON_CHARACTER.test(key)) return { ok: false, reason: 'typing' }
  const other = matchAction(settings, context, combo)
  if (other) return { ok: false, reason: 'conflict', action: other }
  return { ok: true }
}

function withBindings(settings: ShortcutSettings, action: ShortcutAction, combos: string[], now: number): ShortcutSettings {
  const bindings = { ...settings.bindings, [action]: combos }
  const defaults = definitionOf(action).defaults
  if (combos.length === defaults.length && combos.every((c, i) => c === defaults[i])) delete bindings[action]
  return { bindings, updatedAt: now }
}

/** 驗證通過才加入；回傳新設定與驗證結果 */
export function addBinding(
  settings: ShortcutSettings,
  action: ShortcutAction,
  combo: string,
  now: number,
): { settings: ShortcutSettings; check: BindingCheck } {
  const check = checkBinding(settings, action, combo)
  if (!check.ok) return { settings, check }
  return { settings: withBindings(settings, action, [...bindingsOf(settings, action), combo], now), check }
}

export function removeBinding(settings: ShortcutSettings, action: ShortcutAction, combo: string, now: number): ShortcutSettings {
  const current = bindingsOf(settings, action)
  if (!current.includes(combo)) return settings
  return withBindings(settings, action, current.filter((c) => c !== combo), now)
}

export function resetAction(settings: ShortcutSettings, action: ShortcutAction, now: number): ShortcutSettings {
  if (!(action in settings.bindings)) return settings
  const bindings = { ...settings.bindings }
  delete bindings[action]
  return { bindings, updatedAt: now }
}

export function resetAll(now: number): ShortcutSettings {
  return { bindings: {}, updatedAt: now }
}

const KEY_LABELS: Record<string, string> = {
  ArrowUp: '↑',
  ArrowDown: '↓',
  ArrowLeft: '←',
  ArrowRight: '→',
  Slash: '/',
  Backslash: '\\',
  Period: '.',
  Comma: ',',
  Semicolon: ';',
  Quote: "'",
  BracketLeft: '[',
  BracketRight: ']',
  Minus: '-',
  Equal: '=',
  Backquote: '`',
  Space: '空白鍵',
}

/** 顯示用文字：mac 用 ⌘ ⌥ ⇧，其他平台用 Ctrl+Alt+Shift+ */
export function formatCombo(combo: string, mac: boolean): string {
  const parts = combo.split('+')
  const key = parts.pop()!
  const label = KEY_LABELS[key] ?? key
  const names = parts.map((m) => (mac ? { Mod: '⌘', Alt: '⌥', Shift: '⇧' } : { Mod: 'Ctrl', Alt: 'Alt', Shift: 'Shift' })[m as 'Mod'])
  return mac ? [...names, label].join('') : [...names, label].join('+')
}
