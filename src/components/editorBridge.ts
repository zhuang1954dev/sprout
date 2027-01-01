import type { IndentDirection } from '../core/lineIndent'
import type { EditKind, EditState } from '../core/editStep'
import type { LatexCommand } from '../core/latexCommands'
import type { TextEdit } from '../core/latexInput'
import type { Segment } from '../core/model'
import type { NoteConvertMode } from '../core/noteLines'
import { formulaToText, textToFormula } from '../core/plainTextFormula'
import type { ShortcutAction } from '../core/shortcuts'
import type { Step } from '../core/step'
import { unitLength } from '../core/noteLines'
import type { LinkTarget } from './contentEditor'
import type { Edit } from './editTracker'

/** 可以輸入的編輯器（節點或編輯面板）；縮排、行內格式與插入作用在最後取得焦點的那一個 */
export interface InputEditor {
  indent(direction: IndentDirection): void
  /** 插入網址的語法 `[]()` */
  insertUrl?(): void
  /** 「連結節點」要取代的範圍 */
  linkTarget?(): LinkTarget | undefined
  applyEdit?(edit: TextEdit, kind: EditKind): void
  /** 游標在剛插入的網址語法裡，還沒填完 */
  inUrl?(): boolean
  /** 游標移到範本或網址語法的下一格 */
  nextSlot?(): void
  wrap?(marker: string): void
  insertContent?(content: Segment[]): void
  convertNote?(mode: NoteConvertMode): void
  convertTable?(): void
  insertCodeBlock?(): void
  insertNote?(): void
  insertFormula?(): void
  /** 把游標所在的公式換成行內或區塊公式 */
  setFormulaDisplay?(display: boolean): void
  /** 在公式裡插入指令的範本 */
  insertLatex?(command: LatexCommand): void
  /** 內容的文字與選取範圍（編輯器單位），功能列依此換內容 */
  text?(): string
  selection?(): [number, number]
  focus?(): void
  /** 結束輸入法選字，把選字的結果算成一次輸入 */
  settle?(): void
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
  /** 保存內容，仍在編輯中 */
  save?(): void
  /** 執行快捷鍵設定「編輯中」情境的動作（例如結束編輯後新增子節點） */
  run?(action: ShortcutAction): void
  /** 把一次輸入寫進復原紀錄 */
  record?(content: Segment[], edit: Edit): void
  /** 退回或重做編輯中的一步；沒有可以退回或重做的步驟時回傳 null */
  move?(direction: 'undo' | 'redo'): Step | null
}

let active: ActiveEditor | null = null
let focused: InputEditor | null = null

/** 節點與編輯面板之間交換焦點的輸入區；範圍以編輯器單位表示（兩邊內容相同，位置可以直接對應） */
export interface FocusTarget {
  selection(): [number, number]
  focusAt(start: number, end: number): void
  /** 只記下選取範圍，不取得焦點 */
  keepSelection?(start: number, end: number): void
  /** 目前只顯示結果，不能在這裡打字（面板在節點旁邊時） */
  passive?(): boolean
}

export type FocusSide = 'node' | 'panel'

const focusTargets: { node: FocusTarget | null; panel: (FocusTarget & Partial<InputEditor>) | null } = { node: null, panel: null }
/** 進入編輯時要把焦點交給面板，但面板的輸入區還沒出現 */
let pendingPanelFocus = false

/** 面板的按鈕加入、等進入編輯後執行的插入 */
let pendingInsert: ((editor: InputEditor) => void) | null = null
/** 畫布提供的「進入編輯、游標放在內容最後」 */
let editAtEnd: ((id: string) => void) | null = null

export function registerEditor(editor: ActiveEditor): () => void {
  active = editor
  draftState = null
  return () => {
    if (active !== editor) return
    active = null
    focused = null
    pendingPanelFocus = false
    pendingInsert = null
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
export function registerFocusTarget<S extends FocusSide>(side: S, target: NonNullable<(typeof focusTargets)[S]>): () => void {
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

/** 最後輸入的是面板 */
export const typingInPanel = () => focused !== null && focused === focusTargets.panel

/** 編輯中的「切換焦點」：從 from 移到另一邊，游標位置不變；另一邊沒有輸入區時不動 */
export function toggleEditFocus(from: FocusSide) {
  moveFocus(from, from === 'node' ? 'panel' : 'node')
}

/** 編輯器取得焦點時呼叫；回傳的函式在卸載時解除 */
export function focusEditor(editor: InputEditor): () => void {
  focused = editor
  const insert = pendingInsert
  if (insert) {
    pendingInsert = null
    queueMicrotask(() => insert(editor))
  }
  return () => {
    if (focused === editor) focused = null
  }
}

interface LabelInput {
  text(): string
  selection(): [number, number]
  focus(): void
  settle(): void
}

/** 關聯線上的輸入框只有純文字：格式、插入等動作移到編輯面板的相同位置執行；面板沒有輸入區時不動作 */
export function labelEditor(input: LabelInput): InputEditor {
  const onPanel = <T>(run: (panel: Partial<InputEditor>) => T): T | undefined => {
    const { panel } = focusTargets
    if (!panel) return undefined
    panel.focusAt(...input.selection())
    return run(panel)
  }
  return {
    ...input,
    indent: (direction) => onPanel((panel) => panel.indent?.(direction)),
    insertUrl: () => onPanel((panel) => panel.insertUrl?.()),
    linkTarget: () => onPanel((panel) => panel.linkTarget?.()),
    wrap: (marker) => onPanel((panel) => panel.wrap?.(marker)),
    insertContent: (content) => onPanel((panel) => panel.insertContent?.(content)),
    convertNote: (mode) => onPanel((panel) => panel.convertNote?.(mode)),
    convertTable: () => onPanel((panel) => panel.convertTable?.()),
    insertCodeBlock: () => onPanel((panel) => panel.insertCodeBlock?.()),
    insertNote: () => onPanel((panel) => panel.insertNote?.()),
    insertFormula: () => onPanel((panel) => panel.insertFormula?.()),
    setFormulaDisplay: (display) => onPanel((panel) => panel.setFormulaDisplay?.(display)),
    insertLatex: (command) => onPanel((panel) => panel.insertLatex?.(command)),
  }
}

/** 最後取得焦點的編輯器；沒有時為節點編輯器 */
export function inputEditor(): InputEditor | null {
  return focused ?? active
}

/** 面板的按鈕加入的內容：編輯中插入在游標位置；否則等進入編輯、編輯器取得焦點後插入（游標在內容最後） */
export const insertWhenEditing = (content: Segment[]) => whenEditing((editor) => editor.insertContent?.(content))

/** 動作列的「公式」：插入空的公式，時機同 insertWhenEditing */
export const insertFormulaWhenEditing = () => whenEditing((editor) => editor.insertFormula?.())

function whenEditing(insert: (editor: InputEditor) => void) {
  const editor = active ? inputEditor() : null
  if (editor) insert(editor)
  else pendingInsert = insert
}

export function registerEditAtEnd(start: (id: string) => void): () => void {
  editAtEnd = start
  return () => {
    if (editAtEnd === start) editAtEnd = null
  }
}

/** 進入節點或關聯線的編輯，游標放在內容最後（同快捷鍵進入編輯） */
export function startEditingAtEnd(id: string) {
  editAtEnd?.(id)
}

export function commitEditing() {
  active?.commit()
}

/** 使用編輯面板以外的功能前呼叫：保存編輯中的內容，仍在編輯中 */
export function saveEditing() {
  inputEditor()?.settle?.()
  active?.save?.()
}

/** 焦點回到最後輸入的編輯器，游標在原處（例如關閉整頁之後） */
export function focusEditing() {
  // 節點只顯示結果時改到面板的相同位置
  if (focusTargets.node?.passive?.() && !typingInPanel() && moveFocus('node', 'panel')) return
  inputEditor()?.focus?.()
}

export function runEditingAction(action: ShortcutAction) {
  active?.run?.(action)
}

export function indentEditing(direction: IndentDirection) {
  inputEditor()?.indent(direction)
}

/** 編輯中的內容：節點與編輯面板輸入時互相同步；source 為送出的編輯器 */
type DraftListener = (content: Segment[], source: object) => void

const draftListeners = new Set<DraftListener>()
let draft: Segment[] | null = null
/** 最後一次輸入後編輯區的內容與游標 */
let draftState: EditState | null = null
const restoreListeners = new Set<(state: EditState) => void>()

/** edit 為這次輸入；沒有時（進入編輯、輸入法選字中）只同步內容，不寫進復原紀錄 */
export function publishDraft(content: Segment[], source: object, edit?: Edit) {
  draft = content
  if (edit) {
    draftState = edit.after
    active?.record?.(content, edit)
  }
  draftListeners.forEach((listener) => listener(content, source))
}

/** 不經過編輯區修改編輯中的內容（例如在渲染結果調整圖片），算一步 */
export function changeDraft(content: Segment[]) {
  const before = draftState ?? { content: formulaToText(draft ?? []), selection: [0, 0] }
  const source = formulaToText(content)
  const length = unitLength(source)
  const [start, end] = before.selection
  publishDraft(content, {}, { kind: 'other', before, after: { content: source, selection: [Math.min(start, length), Math.min(end, length)] } })
}

/** 編輯中退回或重做一步，節點與面板的內容和游標一起還原 */
export function moveEditing(direction: 'undo' | 'redo') {
  inputEditor()?.settle?.()
  const edit = active?.move?.(direction)?.edit
  if (!edit) return
  const state = direction === 'undo' ? edit.before : edit.after
  draftState = state
  restoreListeners.forEach((listener) => listener(state))
  publishDraft(textToFormula(state.content), {})
}

/** 退回或重做後，編輯區放回當時的內容與游標 */
export function subscribeRestore(listener: (state: EditState) => void): () => void {
  restoreListeners.add(listener)
  return () => restoreListeners.delete(listener)
}

export function subscribeDraft(listener: DraftListener): () => void {
  draftListeners.add(listener)
  return () => draftListeners.delete(listener)
}

/** 結束編輯、保存內容後清除草稿，下一個編輯（同一個事件中進入）不會讀到上一個的內容 */
export function clearDraft() {
  draft = null
  draftState = null
}

/** 編輯中才開啟的面板、選項與模式：按 Esc 時比編輯先關閉，最後開啟的最先 */
const escapeLayers: (() => void)[] = []

export function registerEscapeLayer(close: () => void): () => void {
  escapeLayers.push(close)
  return () => {
    const index = escapeLayers.lastIndexOf(close)
    if (index >= 0) escapeLayers.splice(index, 1)
  }
}

/** 關閉最後開啟的一層；沒有時回傳 false */
export function closeEscapeLayer(): boolean {
  const close = escapeLayers.at(-1)
  close?.()
  return close !== undefined
}

/** 編輯中按 Esc：先關閉最後開啟的一層，沒有時結束編輯 */
export function escapeEditing(finish: () => void = commitEditing) {
  if (!closeEscapeLayer()) finish()
}

/** 目前編輯中的內容；沒有編輯時為 null */
export function currentDraft(): Segment[] | null {
  return active ? draft : null
}

/** 手機要隱藏面板的輸入區時：節點編輯器記下相同的游標位置，不取得焦點（不跳出鍵盤），之後的插入在這個位置 */
export function keepCaretInNode() {
  const selection = inputEditor()?.selection?.()
  if (selection) focusTargets.node?.keepSelection?.(...selection)
}

/** 焦點在 container 內時移回節點編輯器（例如要隱藏面板的輸入區時），游標位置不變，不結束編輯 */
export function focusNodeEditor(container: Element | null) {
  if (container?.contains(document.activeElement) && !moveFocus('panel', 'node')) document.querySelector<HTMLElement>('.mind-editor')?.focus({ preventScroll: true })
}
