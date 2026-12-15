import type { IndentDirection } from '../core/lineIndent'
import type { Segment } from '../core/model'
import type { NoteConvertMode } from '../core/noteLines'
import type { ShortcutAction } from '../core/shortcuts'
import type { TextStylePatch } from '../core/textStyleEdit'

/** 可以輸入的編輯器（節點或編輯面板）；縮排、連結、行內格式與插入作用在最後取得焦點的那一個 */
export interface InputEditor {
  indent(direction: IndentDirection): void
  openLink(): void
  wrap?(marker: string): void
  insertContent?(content: Segment[]): void
  convertNote?(mode: NoteConvertMode): void
  focus?(): void
  /** 是否選取了文字 */
  hasSelection?(): boolean
  /** 把文字色、字體大小套用到選取的文字；沒有選取時回傳 false */
  applyTextStyle?(patch: TextStylePatch): boolean
}

/** 「轉為備註」快捷鍵動作對應的轉換方式 */
export const NOTE_CONVERT_ACTIONS: Partial<Record<ShortcutAction, NoteConvertMode>> = {
  convertNoteBelow: 'below',
  convertNoteParagraph: 'paragraph',
  convertNoteLine: 'line',
}

/** 編輯中的節點編輯器，供工具列、畫布與編輯面板結束編輯或執行編輯中的動作 */
export interface ActiveEditor extends InputEditor {
  commit(): void
  /** 執行快捷鍵設定「編輯中」情境的動作（例如結束編輯後新增子節點） */
  run?(action: ShortcutAction): void
}

let active: ActiveEditor | null = null
let focused: InputEditor | null = null

/** 節點與編輯面板之間交換焦點的輸入區；範圍以編輯器單位表示（兩邊內容相同，位置可以直接對應） */
export interface FocusTarget {
  selection(): [number, number]
  focusAt(start: number, end: number): void
}

export type FocusSide = 'node' | 'panel'

const focusTargets: Record<FocusSide, FocusTarget | null> = { node: null, panel: null }
/** 進入編輯時要把焦點交給面板，但面板的輸入區還沒出現 */
let pendingPanelFocus = false

/** 頂端列加入、等進入編輯後插入的內容 */
let pendingInsert: Segment[] | null = null
let pendingFormula = false
/** 畫布提供的「進入編輯、游標放在內容最後」 */
let editAtEnd: ((id: string) => void) | null = null
const formulaListeners = new Set<() => void>()

export function registerEditor(editor: ActiveEditor): () => void {
  active = editor
  return () => {
    if (active !== editor) return
    active = null
    focused = null
    pendingPanelFocus = false
    pendingInsert = null
    pendingFormula = false
  }
}

function moveFocus(from: FocusSide, to: FocusSide) {
  const source = focusTargets[from]
  const target = focusTargets[to]
  if (!source || !target) return false
  const [start, end] = source.selection()
  target.focusAt(start, end)
  return true
}

/** 等這次畫面更新完成（節點與面板的內容都已放好）才交出焦點 */
function flushPanelFocus() {
  if (pendingPanelFocus && moveFocus('node', 'panel')) pendingPanelFocus = false
}

/** 節點或面板的輸入區出現時註冊；面板等著接收進入編輯時的焦點時交給它 */
export function registerFocusTarget(side: FocusSide, target: FocusTarget): () => void {
  focusTargets[side] = target
  if (side === 'panel' && pendingPanelFocus) queueMicrotask(flushPanelFocus)
  return () => {
    if (focusTargets[side] === target) focusTargets[side] = null
  }
}

/** 進入編輯時把焦點從節點交給面板，游標位置不變；面板還沒出現時等它註冊 */
export function focusPanelOnStart() {
  pendingPanelFocus = true
  queueMicrotask(flushPanelFocus)
}

/** 編輯中的「切換焦點」：從 from 移到另一邊，游標位置不變；另一邊沒有輸入區時不動 */
export function toggleEditFocus(from: FocusSide) {
  moveFocus(from, from === 'node' ? 'panel' : 'node')
}

/** 編輯器取得焦點時呼叫；回傳的函式在卸載時解除 */
export function focusEditor(editor: InputEditor): () => void {
  focused = editor
  const content = pendingInsert
  if (content) {
    pendingInsert = null
    queueMicrotask(() => editor.insertContent?.(content))
  }
  return () => {
    if (focused === editor) focused = null
  }
}

/** 最後取得焦點的編輯器；沒有時為節點編輯器 */
export function inputEditor(): InputEditor | null {
  return focused ?? active
}

/** 頂端列加入的內容：編輯中插入在游標位置；否則等進入編輯、編輯器取得焦點後插入（游標在內容最後） */
export function insertWhenEditing(content: Segment[]) {
  const editor = active ? inputEditor() : null
  if (editor) editor.insertContent?.(content)
  else pendingInsert = content
}

export function registerEditAtEnd(start: (id: string) => void): () => void {
  editAtEnd = start
  return () => {
    if (editAtEnd === start) editAtEnd = null
  }
}

/** 進入節點編輯，游標放在內容最後（同快捷鍵進入編輯） */
export function startEditingAtEnd(id: string) {
  editAtEnd?.(id)
}

/** 頂端列的「公式」：開啟編輯面板的公式小視窗；面板還沒開啟時，開啟後再開 */
export function requestFormula() {
  if (formulaListeners.size > 0) formulaListeners.forEach((listener) => listener())
  else pendingFormula = true
}

export function subscribeFormulaRequest(listener: () => void): () => void {
  formulaListeners.add(listener)
  if (pendingFormula) {
    pendingFormula = false
    listener()
  }
  return () => formulaListeners.delete(listener)
}

export function commitEditing() {
  active?.commit()
}

export function runEditingAction(action: ShortcutAction) {
  active?.run?.(action)
}

export function indentEditing(direction: IndentDirection) {
  inputEditor()?.indent(direction)
}

export function openLinkEditing() {
  inputEditor()?.openLink()
}

/** 編輯中的內容：節點與編輯面板輸入時互相同步；source 為送出的編輯器 */
type DraftListener = (content: Segment[], source: object) => void

const draftListeners = new Set<DraftListener>()
let draft: Segment[] | null = null

export function publishDraft(content: Segment[], source: object) {
  draft = content
  draftListeners.forEach((listener) => listener(content, source))
}

export function subscribeDraft(listener: DraftListener): () => void {
  draftListeners.add(listener)
  return () => draftListeners.delete(listener)
}

/** 結束編輯、保存內容後清除草稿，下一個編輯（同一個事件中進入）不會讀到上一個的內容 */
export function clearDraft() {
  draft = null
}

/** 目前編輯中的內容；沒有編輯時為 null */
export function currentDraft(): Segment[] | null {
  return active ? draft : null
}

/** 焦點移到的位置是否在編輯面板內（不算結束編輯） */
export function isInEditPanel(target: EventTarget | null): boolean {
  return target instanceof Element && target.closest('[data-panel="edit"]') !== null
}

/** 焦點在 container 內時移回節點編輯器（例如要隱藏面板的輸入區時），不結束編輯 */
export function focusNodeEditor(container: Element | null) {
  if (container?.contains(document.activeElement)) document.querySelector<HTMLElement>('.mind-editor')?.focus({ preventScroll: true })
}
