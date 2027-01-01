import { NEW_ROOT_TEXT, followRootTitle } from '../core/canvasTitle'
import type { ClipNode, ClipRelation } from '../core/clipboardTree'
import { collectTags, insertTrees } from '../core/clipboardTree'
import { replaceTree } from '../core/replaceTree'
import type { EditInfo } from '../core/editStep'
import { createId } from '../core/id'
import type { Canvas, EditLock, Layout, MindFile, MindNode, NodeStyle, Relation, Segment, TagTypeStyle } from '../core/model'
import type { CanvasTarget } from '../core/linkSyntax'
import { canvasWithinLimit } from '../core/nodeLimit'
import * as ops from '../core/operations'
import type { Step } from '../core/step'
import type { History } from './history'
import * as history from './history'
import type { RelationPatch } from '../core/relations'
import { addRelation, deleteRelation, relationsOf, updateRelation } from '../core/relations'
import type { NoteTarget } from '../core/note'
import { setNote, setNoteStyle, setNoteType } from '../core/note'
import { completeChangedUrls, completeItemUrls } from '../core/completeUrls'
import { clearEmptyNote, updateContentWithNote, updateDraftWithNote, updateRelationWithNote } from '../core/noteLines'
import { canvasTargets, isNoteShown, setEditingNoteShown, setNoteShown, toggleSubtree, toggleSubtreeAll } from '../core/noteDisplay'
import type { NoteTypeSettings } from '../core/noteTypes'
import { DEFAULT_NOTE_TYPE_SETTINGS } from '../core/noteTypes'
import * as tags from '../core/tags'
import * as tagTypes from '../core/tagTypes'
import { DEFAULT_PALETTE } from '../core/palette'

/** 新畫布與新檔案的根節點文字 */
export { NEW_ROOT_TEXT }

export interface EditorState {
  history: History
  /** 目前顯示的畫布；切換畫布不算修改，不納入復原紀錄 */
  canvasId: string
  selectedId: string | null
  /** 搬到…：等待選擇目標節點 */
  moving: boolean
  /** 搬到…時用方向鍵選到的目標 */
  moveTargetId: string | null
  /** 統一寬度：點選中的其他節點（不含 selectedId）；不在統一寬度時為 null */
  widthPicks: string[] | null
  /** 選取的關聯線；和 selectedId 不會同時有值 */
  selectedRelationId: string | null
  /** 連線模式：從選取的節點連出關聯線，等待點選目標節點 */
  connecting: boolean
  editingId: string | null
  /** 要移到畫面中央的節點或關聯線（跳轉連結、搜尋跳轉後設定，畫布置中後清除） */
  focusId: string | null
  /** 進行中的編輯；沒有在編輯節點或關聯線標籤時為 null */
  session: EditSession | null
  /** 編輯中時畫布顯示與存檔的檔案（不含編輯中的內容）；沒有不同時為 null */
  settled: MindFile | null
  /** 修改整張 Markdown 中，還沒存檔時為修改的狀態；history 為預覽的結果 */
  document: DocumentEdit | null
}

/** 整張 Markdown 的修改：預覽時不存檔，結束時整次算一步 */
export interface DocumentEdit {
  /** 開始修改前的復原紀錄 */
  base: History
  /** 能否逐步退回、重做文字 */
  undo: boolean
  redo: boolean
}

/** 整張 Markdown 的編輯區，由面板提供 */
export interface DocumentEditor {
  /** 預覽最後的內容，之後就存檔 */
  settle(): void
  /** 退回或重做一步文字；沒有步驟時回傳 false */
  move(direction: 'undo' | 'redo'): boolean
}

/** 一次編輯：從進入到結束編輯，期間的步驟都記在同一份復原紀錄 */
export interface EditSession {
  id: string
  target: NoteTarget
  canvasId: string
  /** 進入編輯時（或最後一次保存內容時）的項目 */
  original: MindNode | Relation
  /** 進入編輯時（或最後一次保存內容時）的畫布名稱 */
  title: string
}

/** 跳轉連結的結果：目標畫布或節點已刪除時通知使用者 */
export type GoToResult = 'ok' | 'missing-canvas' | 'missing-node'

export interface EditorStore {
  getState(): EditorState
  subscribe(listener: () => void): () => void
  select(id: string | null): void
  /** 搬到…：選取非根節點時進入選擇目標 */
  startMoving(): void
  cancelMoving(): void
  setMoveTarget(id: string): void
  /** 選擇目標：選取的節點連同分支成為目標的最後一個子節點，算一步；目標是自己或自己的分支時不移動並回傳 false */
  moveTo(targetId: string): boolean
  /** 統一寬度：選取節點時進入點選模式 */
  startUnifyWidth(): void
  /** 統一寬度中點節點：加入或移出（點選取的節點本身沒有作用） */
  toggleWidthPick(id: string): void
  cancelUnifyWidth(): void
  /** 設定選取節點與點選節點的固定寬度，算一步並離開統一寬度；沒有點選其他節點時沒有作用 */
  finishUnifyWidth(width: number): void
  /** 恢復選取節點的自動寬度，算一步 */
  resetWidth(): void
  startEditing(id: string): void
  /** 開始編輯關聯線標籤並選取它 */
  startEditingRelation(id: string): void
  /** 記錄編輯中的一次輸入（content 為編輯區的內容）；依規則和前一步合成一步。畫布與存檔等結束編輯才更新 */
  recordEdit(target: NoteTarget, content: Segment[], edit: Omit<EditInfo, 'target'>): void
  /** 編輯中退回或重做一步，仍在編輯中；回傳那一步，不能再退回（已是進入編輯時的內容）或重做時為 null */
  moveEditing(direction: 'undo' | 'redo'): Step | null
  /** 保存編輯中的內容（畫布與存檔的版本跟上目前的內容），仍在編輯中，仍可退回到進入編輯時的內容 */
  saveEditing(): void
  stopEditing(): void
  addChild(): void
  addSibling(): void
  /**
   * 刪除選取的節點（含分支與連到它們的關聯線）或選取的關聯線；
   * 之後改選下一個同層節點，selectPrevious 時改選上一個，都沒有就選父節點
   */
  deleteSelected(selectPrevious?: boolean): void
  selectRelation(id: string): void
  /** 從選取的節點進入連線模式；編輯中時仍在編輯中 */
  startConnecting(): void
  cancelConnecting(): void
  /** 連線模式中點選目標節點：建立關聯線並選取它，編輯中時留在原本的節點繼續編輯；點自己時不建立，仍在連線模式 */
  connectTo(targetId: string): void
  /** 修改一條關聯線（把手、標籤、樣式），算一步並選取它，編輯其他項目時不改選；沒有變化時不新增紀錄 */
  updateRelation(id: string, patch: RelationPatch): void
  /** 結束關聯線標籤的編輯：編輯面板內容的 `>` 行存成備註並選取這條線；沒有以 recordEdit 記錄的修改算一步 */
  updateRelationWithNote(id: string, edited: Segment[]): void
  /** 預覽關聯線的修改（例如拖曳選色器），不新增復原紀錄；之後的 updateRelation 以預覽前為基準 */
  previewRelation(id: string, patch: RelationPatch): void
  /** 貼上分支為 parentId 的子節點並選取第一個 */
  pasteChildren(parentId: string, trees: ClipNode[], relations?: ClipRelation[]): void
  /** 開始修改整張 Markdown；之後的其他操作都會先存檔 */
  startDocument(): void
  /** 以修改中的 Markdown 更新畫布但不存檔；每次都以開始修改前的畫布比對，超過節點上限時維持原樣並回傳 false。source 為修改前的 Markdown 轉成的節點樹，沒有改到的節點維持原樣 */
  previewDocument(root: ClipNode, source?: ClipNode): boolean
  setDocumentHistory(available: { undo: boolean; redo: boolean }): void
  /** 結束修改整張 Markdown 並存檔，算一步；沒有在修改時不動作 */
  commitDocument(): void
  /** 面板的編輯區出現時註冊；回傳解除的函式 */
  registerDocument(editor: DocumentEditor): () => void
  updateContent(id: string, content: Segment[]): void
  /** 結束編輯：編輯區的 `>` 行拆成備註；沒有以 recordEdit 記錄的修改算一步，都沒有改變時只結束編輯 */
  updateContentWithNote(id: string, edited: Segment[]): void
  /** 保存節點或關聯線的備註（預設為目前畫布）；內容有改變才算一步，保留選取與編輯狀態；清空即刪除備註 */
  setNote(target: NoteTarget, note: Segment[], canvasId?: string): void
  /** 設定備註的類型（undefined 為無類型），算一步 */
  setNoteType(target: NoteTarget, typeId: string | undefined, canvasId?: string): void
  /** 以名稱替目前畫布的節點加上標籤（同名沿用，否則以 color 新增）；以下標籤操作有改變才算一步，保留選取 */
  addTag(nodeId: string, name: string, color: string): void
  /** 替目前畫布的節點貼上或撕下標籤 */
  setNodeTag(nodeId: string, tagId: string, on: boolean): void
  /** 改名；新名稱已存在時合併成該標籤 */
  renameTag(tagId: string, name: string): void
  recolorTag(tagId: string, color: string): void
  /** 新增屬於指定類型的標籤，不貼在節點上 */
  createTag(name: string, typeId: string): void
  /** 刪除標籤，所有畫布中的節點一併撕下 */
  deleteTag(tagId: string): void
  /** 新增標籤類型（樣式同「一般」）；名稱不正確或重複時不新增並回傳 false。以下類型操作有改變才算一步 */
  addTagType(name: string): boolean
  /** 類型改名；名稱不正確或重複時不改並回傳 false */
  renameTagType(typeId: string, name: string): boolean
  setTagTypeStyle(typeId: string, patch: Partial<TagTypeStyle>): void
  /** 刪除類型，屬於它的標籤改成預設類型；預設類型不能刪除 */
  deleteTagType(typeId: string): void
  setDefaultTagType(typeId: string): void
  /** 改變標籤所屬的類型 */
  setTagType(tagId: string, typeId: string): void
  moveNode(id: string, parentId: string, index: number): void
  /** 選取節點與同層的前一個（-1）或後一個（1）交換位置 */
  moveSelected(offset: -1 | 1): void
  setCollapsed(id: string, collapsed: boolean): void
  /** 全部收合（保留根節點與第一層）或全部展開 */
  setAllCollapsed(collapsed: boolean): void
  /** 切換選取的節點或關聯線的備註顯示；算一步，選取與編輯狀態不變 */
  toggleNoteShown(): void
  /** 展開／收合選取節點的子節點及其備註（含選取節點的備註）；算一步，選取與編輯狀態不變 */
  toggleSubtree(): void
  /** 展開／收合選取節點的全部子節點及其備註：展開時所有層級取消收合，收合時只收合選取節點；算一步，選取與編輯狀態不變 */
  toggleSubtreeAll(): void
  /** 展開或收起目前畫布所有節點與關聯線的備註；算一步 */
  setAllNoteShown(shown: boolean): void
  /** 編輯中切換備註展開：不要求已有備註；有改變才算一步，和內容的修改分開復原，仍在編輯中 */
  setEditingNoteShown(target: NoteTarget, shown: boolean): void
  setLayout(layout: Layout): void
  /** 目前畫布的「編輯時節點置中」；undefined 為跟著全域設定 */
  setEditLock(editLock: EditLock | undefined): void
  /** 套用樣式到選取節點；有預覽時以預覽前的狀態為基準，算一步；編輯中時仍在編輯中 */
  setStyle(patch: Partial<NodeStyle>): void
  /** 預覽選取節點的樣式：畫面立即更新，不新增復原紀錄（例如拖曳透明度滑桿時） */
  previewStyle(patch: Partial<NodeStyle>): void
  /** 修改選取節點或關聯線的備註樣式（undefined 的項目回到類型樣式）；有預覽時以預覽前為基準，算一步；編輯中時仍在編輯中 */
  setNoteStyle(patch: Partial<NodeStyle>): void
  /** 預覽備註樣式：畫面立即更新，不新增復原紀錄 */
  previewNoteStyle(patch: Partial<NodeStyle>): void
  /** 切換到另一個畫布並選取其根節點 */
  switchCanvas(canvasId: string): void
  /** 在最後新增畫布並切換過去 */
  addCanvas(): void
  renameCanvas(canvasId: string, title: string): void
  /** 刪除畫布（最後一個不能刪）；刪除目前畫布時切換到相鄰的畫布 */
  deleteCanvas(canvasId: string): void
  /** 跳到畫布或畫布中的節點：切換畫布，節點被收合時展開上層，選取並要求置中 */
  goTo(target: CanvasTarget): GoToResult
  /** 跳到目前畫布的節點或關聯線：被收合隱藏時展開上層（算一步），選取並要求置中 */
  reveal(target: NoteTarget): void
  /** 展開隱藏節點或關聯線的上層（算一步），選取與編輯狀態不變 */
  expandTo(target: NoteTarget): void
  clearFocus(): void
  /** 修改整張 Markdown 時先逐步退回文字，沒有可以退回的文字時才退回一步 */
  undo(): void
  redo(): void
  /** 開啟另一個檔案：重設復原紀錄，顯示第一個畫布 */
  loadFile(file: MindFile): void
  /** 套用其他裝置的修改：移除和修改的項目有關的步驟（其他步驟保留），保留仍存在的畫布與選取 */
  applyRemote(file: MindFile): void
  /** 修改目前檔案標題，不納入復原紀錄 */
  setTitle(title: string): void
  /** 修改目前檔案的所屬資料夾或釘選，不納入復原紀錄（復原、重做時維持修改後的狀態） */
  organize(change: (file: MindFile) => MindFile): void
}

/** 畫布顯示與存檔的檔案；不含編輯中的內容 */
export function currentFile(state: EditorState): MindFile {
  return state.settled ?? state.history.present
}

/** 存檔的檔案；修改整張 Markdown 時不含預覽的結果 */
export function savedFile(state: EditorState): MindFile {
  return state.document?.base.present ?? currentFile(state)
}

export function currentCanvas(state: EditorState): Canvas {
  const file = currentFile(state)
  return ops.findCanvas(file, state.canvasId) ?? file.canvases[0]
}

/** 目前的畫布，含編輯中的內容 */
export function currentLive({ history: { present }, canvasId }: EditorState): Canvas {
  return ops.findCanvas(present, canvasId) ?? present.canvases[0]
}

const targetItem = (canvas: Canvas, { kind, id }: NoteTarget): MindNode | Relation | undefined =>
  kind === 'node' ? canvas.nodes[id] : relationsOf(canvas)[id]

const isSameTarget = (a: NoteTarget | undefined, b: NoteTarget) => a?.kind === b.kind && a.id === b.id

function createSession(state: EditorState, target: NoteTarget): EditSession | null {
  const canvas = currentLive(state)
  const original = targetItem(canvas, target)
  return original ? { id: createId(), target, canvasId: canvas.id, original, title: canvas.title } : null
}

/** 編輯中的項目換回進入編輯時的文字與備註，跟隨根節點的畫布名稱也換回；其他修改（例如樣式）保留 */
function settledFile(file: MindFile, { target, canvasId, original, title }: EditSession): MindFile {
  const canvas = ops.findCanvas(file, canvasId)
  if (!canvas) return file
  const restore = <T extends MindNode | Relation>(item: T, fields: Partial<T>): T => {
    const next = { ...item, ...fields }
    if (original.note) next.note = original.note
    else delete next.note
    return next
  }
  if (target.kind === 'node') {
    const { content } = original as MindNode
    const settled = { ...canvas, nodes: { ...canvas.nodes, [target.id]: restore(canvas.nodes[target.id], { content }) } }
    const renamed = target.id === canvas.rootId && followRootTitle(file, { ...settled, title }, { ...canvas, title }).title === canvas.title
    return ops.replaceCanvas(file, renamed ? { ...settled, title } : settled)
  }
  const relations = relationsOf(canvas)
  const { label } = original as Relation
  return ops.replaceCanvas(file, { ...canvas, relations: { ...relations, [target.id]: restore(relations[target.id], { label }) } })
}

/** 結束編輯時的整理：補上網址的開頭，沒有備註時移除備註的類型等設定 */
const tidyItem = (canvas: Canvas, target: NoteTarget): Canvas => clearEmptyNote(completeItemUrls(canvas, target), target)

/** 節點存在且上層都沒有收合 */
export function isVisible(canvas: Canvas, id: string): boolean {
  let parentId = canvas.nodes[id]?.parentId
  while (parentId) {
    const parent = canvas.nodes[parentId]
    if (parent.collapsed) return false
    parentId = parent.parentId
  }
  return id in canvas.nodes
}

/** 節點看得到，或關聯線的兩端都看得到 */
function isTargetVisible(canvas: Canvas, target: NoteTarget): boolean {
  if (target.kind === 'node') return isVisible(canvas, target.id)
  const relation = relationsOf(canvas)[target.id]
  return relation !== undefined && isVisible(canvas, relation.sourceId) && isVisible(canvas, relation.targetId)
}

/** 以 file 的內容作為這次編輯已保存的內容 */
function savedSession(file: MindFile, session: EditSession): EditSession {
  const canvas = ops.findCanvas(file, session.canvasId)
  const original = canvas && targetItem(canvas, session.target)
  return original ? { ...session, original, title: canvas.title } : session
}

function firstLevelAncestor(canvas: Canvas, id: string): string {
  let current = id
  let parentId = canvas.nodes[current].parentId
  while (parentId !== null && canvas.nodes[parentId].parentId !== null) {
    current = parentId
    parentId = canvas.nodes[current].parentId
  }
  return current
}

function nextSelectionAfterDelete(canvas: Canvas, id: string, selectPrevious: boolean): string {
  const parentId = canvas.nodes[id].parentId!
  const siblings = canvas.nodes[parentId].children
  const index = siblings.indexOf(id)
  if (selectPrevious) return siblings[index - 1] ?? parentId
  return siblings[index + 1] ?? siblings[index - 1] ?? parentId
}

/** 刪除畫布後要顯示的畫布：原位置的下一個，沒有就是上一個 */
function neighborCanvas(before: MindFile, after: MindFile, canvasId: string): Canvas {
  const index = Math.max(0, before.canvases.findIndex((canvas) => canvas.id === canvasId))
  return after.canvases[Math.min(index, after.canvases.length - 1)]
}

/** 復原／重做一步後要顯示的畫布：這一步改到目前畫布或沒改到畫布時留在原處，否則為改到的畫布；目前畫布不在了就顯示相鄰的 */
function canvasAfterHistoryMove(before: MindFile, after: MindFile, canvasId: string, step: Step): Canvas {
  const current = ops.findCanvas(after, canvasId)
  if (current && step.canvases[canvasId]) return current
  const changed = after.canvases.filter((canvas) => step.canvases[canvas.id])
  return changed.find((canvas) => canvas.id === step.at.canvasId) ?? changed[0] ?? current ?? neighborCanvas(before, after, canvasId)
}

/** 選取的節點在畫布中仍可見就保留，否則選根節點 */
function keepSelection(canvas: Canvas, selectedId: string | null): string {
  return selectedId && isVisible(canvas, selectedId) ? selectedId : canvas.rootId
}

export interface EditorStoreOptions {
  /** 修改會讓畫布超過節點上限而被擋下時通知 */
  onNodeLimit?: () => void
  /** 貼上或套用 Markdown 時新增標籤所用的顏色（依序使用）；預設為預設色票的第 2～7 色 */
  tagColors?: () => readonly string[]
  /** 帳號的備註類型設定：貼上時不在其中的類型改為無類型 */
  noteTypes?: () => NoteTypeSettings
}

/** 修改整張 Markdown 中也不會先存檔的操作（復原、重做自己處理） */
const DOCUMENT_SAFE: ReadonlySet<string> = new Set<keyof EditorStore>([
  'getState',
  'subscribe',
  'saveEditing',
  'clearFocus',
  'startDocument',
  'previewDocument',
  'setDocumentHistory',
  'commitDocument',
  'registerDocument',
  'undo',
  'redo',
])

/** 修改整張 Markdown 中使用其他操作（選取節點、收合、新增節點等）時，先存檔再執行 */
function savingDocument(store: EditorStore): EditorStore {
  const guarded = Object.entries(store).map(([name, run]) => [
    name,
    DOCUMENT_SAFE.has(name)
      ? run
      : (...args: unknown[]) => {
          store.commitDocument()
          return run(...args)
        },
  ])
  return Object.fromEntries(guarded) as EditorStore
}

export function createEditorStore(
  file: MindFile,
  { onNodeLimit, tagColors = () => tags.newTagColors(DEFAULT_PALETTE), noteTypes = () => DEFAULT_NOTE_TYPE_SETTINGS }: EditorStoreOptions = {},
): EditorStore {
  let state: EditorState = {
    history: history.createHistory(file),
    canvasId: file.canvases[0].id,
    selectedId: file.canvases[0].rootId,
    moving: false,
    moveTargetId: null,
    widthPicks: null,
    selectedRelationId: null,
    connecting: false,
    editingId: null,
    focusId: null,
    session: null,
    settled: null,
    document: null,
  }
  const listeners = new Set<() => void>()

  /** 搬到…與統一寬度只在選取節點、未編輯、未連線且同一張畫布時保留；點選的節點去掉已不存在的 */
  const normalize = (value: EditorState): EditorState => {
    const active = value.selectedId !== null && value.editingId === null && !value.connecting && value.canvasId === state.canvasId
    let next = value.moving && !active ? { ...value, moving: false, moveTargetId: null } : value
    if (next.widthPicks) {
      const nodes = currentCanvas(next).nodes
      const picks = active && !next.moving ? next.widthPicks.filter((id) => nodes[id] && id !== next.selectedId) : null
      if (picks?.length !== next.widthPicks.length) next = { ...next, widthPicks: picks }
    }
    return next
  }

  /** 選取與畫布仍在這次編輯的目標上 */
  const inSession = (value: EditorState, { target, canvasId }: EditSession): boolean => {
    if (value.canvasId !== canvasId) return false
    const { nodes } = currentLive(value)
    if (target.kind === 'node') return value.editingId === target.id && target.id in nodes
    return value.editingId === null && value.selectedRelationId === target.id && target.id in relationsOf(currentLive(value))
  }

  /** 離開編輯的目標時結束這次編輯；進入節點編輯時開始新的一次。contentOnly 為只改到編輯中的內容，畫布與存檔的版本不變 */
  const withSession = (value: EditorState, contentOnly: boolean): EditorState => {
    let next = value
    const previous = state.session
    if (previous && (next.session?.id !== previous.id || !inSession(next, previous))) {
      next = { ...next, history: history.endEditing(next.history, previous.id), session: next.session?.id === previous.id ? null : next.session }
      if (previewBase) previewBase = history.endEditing(previewBase, previous.id)
    }
    if (!next.session && next.editingId !== null) next = { ...next, session: createSession(next, { kind: 'node', id: next.editingId }) }
    if (!next.session) return next.settled === null ? next : { ...next, settled: null }
    // 開始新的編輯，或剛保存過內容：畫布與存檔的版本就是目前的內容
    if (next.session !== previous) return { ...next, settled: null }
    if (contentOnly) return { ...next, settled: state.settled ?? state.history.present }
    return next.history === state.history ? next : { ...next, settled: settledFile(next.history.present, next.session) }
  }

  const setState = (value: EditorState, contentOnly = false) => {
    const normalized = normalize(value)
    if (normalized === state) return
    const next = withSession(normalized, contentOnly)
    state = next
    listeners.forEach((listener) => listener())
  }

  const apply = (
    next: MindFile,
    selectedId = state.selectedId,
    editingId: string | null = null,
    canvasId = state.canvasId,
    selectedRelationId: string | null = null,
    session = state.session,
  ) => {
    previewBase = null
    setState({
      ...state,
      history: record(next, canvasId, selectedId),
      canvasId,
      selectedId,
      moving: false,
      moveTargetId: null,
      widthPicks: null,
      selectedRelationId,
      connecting: false,
      editingId,
      focusId: state.focusId,
      session,
    })
  }

  /** 目前的檔案，含編輯中的內容；修改都以它為基準 */
  const live = () => state.history.present
  const canvas = () => currentLive(state)

  /** 記錄一步，位置為這次修改的畫布與節點 */
  const record = (next: MindFile, canvasId = state.canvasId, nodeId = state.selectedId): History =>
    history.commit(state.history, next, { canvasId, nodeId }, state.session?.id)

  /** 預覽樣式前的復原紀錄；setStyle 以它為基準 */
  let previewBase: History | null = null

  /** 套用目前畫布的修改（base 為修改前已更新的檔案，例如新增了標籤）；都沒變時不新增紀錄 */
  /** 備註顯示：只改畫布，選取與編輯狀態不變 */
  /** 選取的關聯線或節點 */
  const selectedTarget = (): NoteTarget | null =>
    state.selectedRelationId
      ? { kind: 'relation', id: state.selectedRelationId }
      : state.selectedId
        ? { kind: 'node', id: state.selectedId }
        : null

  /** 展開節點或關聯線兩端的所有上層；已經看得到或不存在時不變 */
  const expandedTo = (current: Canvas, target: NoteTarget): Canvas => {
    const relation = target.kind === 'relation' ? relationsOf(current)[target.id] : undefined
    const ends = relation ? [relation.sourceId, relation.targetId] : target.kind === 'node' ? [target.id] : []
    return ends.reduce((result, id) => ops.expandAncestors(result, id), current)
  }

  const commitNoteDisplay = (next: Canvas) => {
    if (next === canvas()) return
    previewBase = null
    setState({ ...state, history: record(ops.replaceCanvas(live(), next)) })
  }

  /** 改到目前畫布的根節點內容時，畫布名稱跟著更新；編輯根節點時以進入編輯時的名稱與內容為基準 */
  const withRootTitle = (next: Canvas): Canvas => {
    const current = canvas()
    const { session } = state
    const editingRoot = session?.target.kind === 'node' && session.target.id === current.rootId
    return followRootTitle(live(), current, next, editingRoot ? { title: session.title, content: (session.original as MindNode).content } : undefined)
  }

  const applyCanvas = (
    next: Canvas,
    selectedId = state.selectedId,
    editingId: string | null = null,
    base: MindFile = live(),
  ): boolean => {
    const current = canvas()
    if (next === current) return true
    if (!canvasWithinLimit(next) && Object.keys(next.nodes).length > Object.keys(current.nodes).length) {
      onNodeLimit?.()
      return false
    }
    apply(ops.replaceCanvas(base, withRootTitle(next)), selectedId, editingId)
    return true
  }

  /** 依名稱對應分支中的標籤，沒有的新增到檔案 */
  const resolveClipTags = (trees: ClipNode[], now: number) =>
    tags.resolveTags(live(), collectTags(trees), tagColors(), now)

  /** 套用整個檔案的修改（例如標籤清單），保留選取；檔案沒變時不新增紀錄 */
  const applyFile = (next: MindFile) => applyOutside(next, state.selectedId, state.selectedRelationId)

  /**
   * 套用編輯面板以外的操作（收合、版面、標籤、連線等）：編輯中的項目還看得到時，保存內容並留在編輯中；
   * 看不到時結束編輯。沒有在編輯時選取 selectedId 或 selectedRelationId；檔案沒變時不新增紀錄
   */
  const applyOutside = (next: MindFile, selectedId = state.selectedId, selectedRelationId: string | null = null) => {
    if (next === live()) return
    const { session } = state
    const target = session && ops.findCanvas(next, session.canvasId)
    if (!target) apply(next, selectedId, null, state.canvasId, selectedRelationId)
    else if (isTargetVisible(target, session.target))
      apply(next, state.selectedId, state.editingId, state.canvasId, state.selectedRelationId, savedSession(next, session))
    else apply(ops.replaceCanvas(next, tidyItem(target, session.target)), selectedId, null, state.canvasId, selectedRelationId)
  }

  const applyCanvasOutside = (next: Canvas, selectedId = state.selectedId) => {
    if (next !== canvas()) applyOutside(ops.replaceCanvas(live(), next), selectedId)
  }

  const saveEditing = () => {
    if (state.session && state.settled) setState({ ...state, session: savedSession(live(), state.session) })
  }

  const stopEditing = () => {
    if (state.editingId === null && state.session === null) return
    setState({ ...state, editingId: null, session: null })
  }

  /** 結束編輯前先取消未選定的樣式預覽，再整理內容，併入這次編輯的最後一步 */
  const finishEditing = (target: NoteTarget) => {
    if (previewBase) {
      setState({ ...state, history: previewBase })
      previewBase = null
    }
    if (!state.session) return
    const next = withRootTitle(tidyItem(canvas(), target))
    setState({ ...state, history: history.amendEditing(state.history, ops.replaceCanvas(live(), next), state.session.id), editingId: null, session: null })
  }

  let documentEditor: DocumentEditor | null = null
  /** 修改整張 Markdown 時新增的節點 ID：同一個位置沿用，每次預覽不換 */
  const documentIds = new Map<string, string>()

  const commitDocument = () => {
    if (!state.document) return
    documentEditor?.settle()
    const { base } = state.document
    const before = ops.findCanvas(base.present, state.canvasId)!
    const next = completeChangedUrls(before, canvas())
    const present = next === canvas() ? live() : ops.replaceCanvas(live(), followRootTitle(base.present, before, next))
    documentIds.clear()
    setState({
      ...state,
      history: history.commit(base, present, { canvasId: state.canvasId, nodeId: state.selectedId }),
      document: null,
    })
  }

  /** 復原或重做一步；預覽中的樣式不保留 */
  const moveInHistory = (direction: 'undo' | 'redo') => {
    stopEditing()
    const from = previewBase ?? state.history
    const step = direction === 'undo' ? from.past.at(-1) : from.future[0]
    if (!step) return
    const h = history[direction](from)
    previewBase = null
    const target = canvasAfterHistoryMove(from.present, h.present, state.canvasId, step)
    const sameCanvas = target.id === state.canvasId
    const relationId =
      sameCanvas && state.selectedRelationId && relationsOf(target)[state.selectedRelationId] ? state.selectedRelationId : null
    const selectedId = relationId ? null : sameCanvas ? keepSelection(target, state.selectedId) : target.rootId
    setState({
      ...state,
      moving: false,
      moveTargetId: null,
      widthPicks: null,
      history: h,
      canvasId: target.id,
      selectedId,
      selectedRelationId: relationId,
      connecting: false,
      editingId: null,
      focusId: null,
    })
  }

  const store: EditorStore = {
    getState: () => state,
    subscribe(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    select(id) {
      if (
        id === state.selectedId &&
        state.editingId === null &&
        state.selectedRelationId === null &&
        !state.connecting &&
        !state.moving &&
        state.widthPicks === null
      )
        return
      setState({
        ...state,
        selectedId: id,
        selectedRelationId: null,
        connecting: false,
        moving: false,
        moveTargetId: null,
        widthPicks: null,
        editingId: null,
      })
    },
    startMoving() {
      const node = state.selectedId ? canvas().nodes[state.selectedId] : undefined
      if (!node || node.parentId === null || state.moving) return
      setState({ ...state, moving: true, moveTargetId: null, widthPicks: null, connecting: false, editingId: null })
    },
    cancelMoving() {
      if (state.moving) setState({ ...state, moving: false, moveTargetId: null })
    },
    startUnifyWidth() {
      if (!state.selectedId || !canvas().nodes[state.selectedId] || state.widthPicks) return
      setState({ ...state, widthPicks: [], moving: false, moveTargetId: null, connecting: false, editingId: null })
    },
    toggleWidthPick(id) {
      const picks = state.widthPicks
      if (!picks || id === state.selectedId || !canvas().nodes[id]) return
      setState({ ...state, widthPicks: picks.includes(id) ? picks.filter((other) => other !== id) : [...picks, id] })
    },
    cancelUnifyWidth() {
      if (state.widthPicks) setState({ ...state, widthPicks: null })
    },
    finishUnifyWidth(width) {
      const { selectedId, widthPicks } = state
      if (!selectedId || !widthPicks || widthPicks.length === 0) return
      const current = canvas()
      const next = ops.setNodeWidth(current, [selectedId, ...widthPicks], width)
      if (next === current) setState({ ...state, widthPicks: null })
      else applyCanvas(next)
    },
    resetWidth() {
      if (state.selectedId) applyCanvasOutside(ops.setNodeWidth(canvas(), [state.selectedId], undefined))
    },
    setMoveTarget(id) {
      if (state.moving && canvas().nodes[id]) setState({ ...state, moveTargetId: id })
    },
    moveTo(targetId) {
      const { selectedId } = state
      const current = canvas()
      if (!state.moving || !selectedId || !current.nodes[targetId]) return true
      if (ops.isDescendantOrSelf(current, targetId, selectedId)) return false
      const expanded = ops.setCollapsed(current, targetId, false)
      const next = ops.moveNode(expanded, selectedId, targetId, expanded.nodes[targetId].children.length)
      if (next === expanded) setState({ ...state, moving: false, moveTargetId: null })
      else applyCanvas(next)
      return true
    },
    startEditing(id) {
      setState({ ...state, selectedId: id, selectedRelationId: null, connecting: false, moving: false, moveTargetId: null, editingId: id, session: null })
    },
    selectRelation(id) {
      if (!relationsOf(canvas())[id]) return
      setState({ ...state, selectedId: null, selectedRelationId: id, connecting: false, moving: false, moveTargetId: null, editingId: null })
    },
    startConnecting() {
      if (!state.selectedId || state.connecting || Object.keys(currentCanvas(state).nodes).length < 2) return
      setState({ ...state, connecting: true, moving: false, moveTargetId: null })
    },
    cancelConnecting() {
      if (state.connecting) setState({ ...state, connecting: false })
    },
    connectTo(targetId) {
      const { selectedId } = state
      if (!state.connecting || !selectedId || targetId === selectedId) return
      const { canvas: next, relationId } = addRelation(canvas(), selectedId, targetId)
      if (relationId) applyOutside(ops.replaceCanvas(live(), next), null, relationId)
    },
    updateRelation(id, patch) {
      if (previewBase) {
        setState({ ...state, history: previewBase })
        previewBase = null
      }
      const current = canvas()
      const next = updateRelation(current, id, patch)
      if (next === current) {
        if (state.selectedRelationId !== id && !state.session) setState({ ...state, selectedId: null, selectedRelationId: id, connecting: false, editingId: null })
        return
      }
      applyOutside(ops.replaceCanvas(live(), next), null, id)
    },
    startEditingRelation(id) {
      if (!relationsOf(canvas())[id]) return
      setState({ ...state, selectedId: null, selectedRelationId: id, connecting: false, editingId: null, session: createSession(state, { kind: 'relation', id }) })
    },
    recordEdit(target, content, edit) {
      if (previewBase) {
        setState({ ...state, history: previewBase })
        previewBase = null
      }
      if (!isSameTarget(state.session?.target, target)) return
      const next = ops.replaceCanvas(live(), withRootTitle(updateDraftWithNote(canvas(), target, content)))
      const at = { canvasId: state.canvasId, nodeId: target.kind === 'node' ? target.id : null }
      const recorded = history.commitEdit(state.history, next, at, { ...edit, target }, state.session!.id)
      if (recorded !== state.history) setState({ ...state, history: recorded }, true)
    },
    moveEditing(direction) {
      const { session } = state
      const from = previewBase ?? state.history
      if (!session || !(direction === 'undo' ? history.canUndoEditing : history.canRedoEditing)(from, session.id)) return null
      const step = (direction === 'undo' ? from.past.at(-1) : from.future[0])!
      previewBase = null
      setState({ ...state, history: history[direction](from) }, step.edit !== undefined)
      return step
    },
    updateRelationWithNote(id, edited) {
      const current = canvas()
      const target: NoteTarget = { kind: 'relation', id }
      if (isSameTarget(state.session?.target, target) && updateDraftWithNote(current, target, edited) === current) {
        finishEditing(target)
        return
      }
      const next = completeItemUrls(updateRelationWithNote(current, id, edited), target)
      if (next === current) {
        if (state.selectedRelationId !== id) setState({ ...state, selectedId: null, selectedRelationId: id, connecting: false, editingId: null })
        return
      }
      apply(ops.replaceCanvas(live(), next), null, null, state.canvasId, id)
    },
    previewRelation(id, patch) {
      previewBase ??= state.history
      const base = previewBase.present
      const current = ops.findCanvas(base, state.canvasId)
      if (!current) return
      const present = ops.replaceCanvas(base, updateRelation(current, id, patch))
      setState({ ...state, history: { ...previewBase, present } })
    },
    saveEditing,
    stopEditing,
    addChild() {
      const { selectedId } = state
      if (!selectedId) return
      const expanded = ops.setCollapsed(canvas(), selectedId, false)
      const { canvas: next, nodeId } = ops.addChild(expanded, selectedId)
      if (nodeId) applyCanvas(next, nodeId, nodeId)
    },
    addSibling() {
      const { selectedId } = state
      if (!selectedId) return
      const { canvas: next, nodeId } = ops.addSibling(canvas(), selectedId)
      if (nodeId) applyCanvas(next, nodeId, nodeId)
    },
    deleteSelected(selectPrevious = false) {
      const { selectedId, selectedRelationId } = state
      const current = canvas()
      if (selectedRelationId) {
        applyCanvas(deleteRelation(current, selectedRelationId), null)
        return
      }
      if (!selectedId || selectedId === current.rootId || !current.nodes[selectedId]) return
      applyCanvas(ops.deleteNode(current, selectedId), nextSelectionAfterDelete(current, selectedId, selectPrevious))
    },
    pasteChildren(parentId, trees, relations = []) {
      const now = Date.now()
      const { file: base, idOf } = resolveClipTags(trees, now)
      const { canvas: next, ids } = insertTrees(canvas(), parentId, trees, now, relations, idOf, new Set(noteTypes().types.map((type) => type.id)))
      if (ids.length > 0) applyCanvas(next, ids[0], null, base)
    },
    startDocument() {
      if (state.document) return
      const base = previewBase ?? state.history
      previewBase = null
      setState({ ...state, history: base, document: { base, undo: false, redo: false } })
    },
    previewDocument(root, source) {
      if (!state.document) return true
      const { base } = state.document
      const now = Date.now()
      const before = ops.findCanvas(base.present, state.canvasId)!
      const { file, idOf } = tags.resolveTags(base.present, collectTags([root]), tagColors(), now)
      const next = replaceTree(before, root, now, idOf, (path) => {
        const id = documentIds.get(path) ?? createId()
        documentIds.set(path, id)
        return id
      }, source)
      if (!canvasWithinLimit(next) && Object.keys(next.nodes).length > Object.keys(before.nodes).length) return false
      const present = next === before ? base.present : ops.replaceCanvas(file, followRootTitle(base.present, before, next))
      const selectedId = state.selectedId && !next.nodes[state.selectedId] ? next.rootId : state.selectedId
      const selectedRelationId = state.selectedRelationId && relationsOf(next)[state.selectedRelationId] ? state.selectedRelationId : null
      setState({ ...state, history: { ...base, present }, selectedId, selectedRelationId })
      return true
    },
    setDocumentHistory({ undo, redo }) {
      const { document } = state
      if (document && (document.undo !== undo || document.redo !== redo)) setState({ ...state, document: { ...document, undo, redo } })
    },
    commitDocument,
    registerDocument(editor) {
      documentEditor = editor
      return () => {
        if (documentEditor === editor) documentEditor = null
      }
    },
    updateContent(id, content) {
      const next = ops.updateContent(canvas(), id, content)
      if (next === canvas()) {
        stopEditing()
        return
      }
      applyCanvas(next)
    },
    updateContentWithNote(id, edited) {
      const target: NoteTarget = { kind: 'node', id }
      if (isSameTarget(state.session?.target, target) && updateDraftWithNote(canvas(), target, edited) === canvas()) {
        finishEditing(target)
        return
      }
      const next = completeItemUrls(updateContentWithNote(canvas(), id, edited), target)
      if (next === canvas()) {
        stopEditing()
        return
      }
      applyCanvas(next)
    },
    setNote(target, note, canvasId = state.canvasId) {
      const current = ops.findCanvas(live(), canvasId)
      if (!current) return
      const next = setNote(current, target, note)
      if (next === current) return
      previewBase = null
      setState({ ...state, history: record(ops.replaceCanvas(live(), next), canvasId) })
    },
    setNoteType(target, typeId, canvasId = state.canvasId) {
      const current = ops.findCanvas(live(), canvasId)
      if (!current) return
      const next = setNoteType(current, target, typeId)
      if (next === current) return
      previewBase = null
      setState({ ...state, history: record(ops.replaceCanvas(live(), next), canvasId) })
    },
    addTag(nodeId, name, color) {
      applyFile(tags.addTagByName(live(), state.canvasId, nodeId, name, color))
    },
    setNodeTag(nodeId, tagId, on) {
      applyFile(tags.setNodeTag(live(), state.canvasId, nodeId, tagId, on))
    },
    renameTag(tagId, name) {
      applyFile(tags.renameTag(live(), tagId, name))
    },
    recolorTag(tagId, color) {
      applyFile(tags.recolorTag(live(), tagId, color))
    },
    createTag(name, typeId) {
      applyFile(tags.createTag(live(), name, typeId, tags.nextTagColor(live(), tagColors())))
    },
    deleteTag(tagId) {
      applyFile(tags.deleteTag(live(), tagId))
    },
    addTagType(name) {
      const added = tagTypes.addTagType(live(), name)
      if (added) applyFile(added.file)
      return added !== null
    },
    renameTagType(typeId, name) {
      const file = live()
      const type = tagTypes.tagTypesOf(file)[typeId]
      const normalized = tagTypes.normalizeTagTypeName(name)
      if (!type || !normalized) return false
      if (normalized === type.name) return true
      const next = tagTypes.renameTagType(file, typeId, normalized)
      applyFile(next)
      return next !== file
    },
    setTagTypeStyle(typeId, patch) {
      applyFile(tagTypes.setTagTypeStyle(live(), typeId, patch))
    },
    deleteTagType(typeId) {
      applyFile(tagTypes.deleteTagType(live(), typeId))
    },
    setDefaultTagType(typeId) {
      applyFile(tagTypes.setDefaultTagType(live(), typeId))
    },
    setTagType(tagId, typeId) {
      applyFile(tagTypes.setTagType(live(), tagId, typeId))
    },
    moveNode(id, parentId, index) {
      const expanded = ops.setCollapsed(canvas(), parentId, false)
      const next = ops.moveNode(expanded, id, parentId, index)
      if (next !== expanded) applyCanvasOutside(next)
    },
    moveSelected(offset) {
      const { selectedId } = state
      const current = canvas()
      const node = selectedId ? current.nodes[selectedId] : undefined
      if (!node || node.parentId === null) return
      const index = current.nodes[node.parentId].children.indexOf(node.id) + offset
      if (index < 0) return
      const next = ops.moveNode(current, node.id, node.parentId, index)
      if (next !== current) applyCanvasOutside(next)
    },
    setCollapsed(id, collapsed) {
      const next = ops.setCollapsed(canvas(), id, collapsed)
      applyCanvasOutside(next, state.selectedId && isVisible(next, state.selectedId) ? state.selectedId : id)
    },
    setAllCollapsed(collapsed) {
      const next = ops.setAllCollapsed(canvas(), collapsed)
      const { selectedId } = state
      applyCanvasOutside(next, selectedId && !isVisible(next, selectedId) ? firstLevelAncestor(next, selectedId) : selectedId)
    },
    toggleNoteShown() {
      const target = selectedTarget()
      if (!target) return
      const item = target.kind === 'node' ? canvas().nodes[target.id] : relationsOf(canvas())[target.id]
      if (!item?.note) return
      commitNoteDisplay(setNoteShown(canvas(), [target], !isNoteShown(item)))
    },
    toggleSubtree() {
      if (state.selectedId) commitNoteDisplay(toggleSubtree(canvas(), state.selectedId))
    },
    toggleSubtreeAll() {
      if (state.selectedId) commitNoteDisplay(toggleSubtreeAll(canvas(), state.selectedId))
    },
    setAllNoteShown(shown) {
      commitNoteDisplay(setNoteShown(canvas(), canvasTargets(canvas()), shown))
    },
    setEditingNoteShown(target, shown) {
      commitNoteDisplay(setEditingNoteShown(canvas(), target, shown))
    },
    setLayout(layout) {
      applyCanvasOutside(ops.setLayout(canvas(), layout))
    },
    setEditLock(editLock) {
      applyCanvasOutside(ops.setEditLock(canvas(), editLock))
    },
    setStyle(patch) {
      if (previewBase) {
        setState({ ...state, history: previewBase })
        previewBase = null
      }
      const { selectedId } = state
      if (!selectedId) return
      // 在編輯面板設定樣式時仍在編輯中
      applyCanvas(ops.setStyle(canvas(), selectedId, patch), selectedId, state.editingId)
    },
    previewStyle(patch) {
      const { selectedId } = state
      if (!selectedId) return
      previewBase ??= state.history
      const base = previewBase.present
      const current = ops.findCanvas(base, state.canvasId)
      if (!current) return
      const present = ops.replaceCanvas(base, ops.setStyle(current, selectedId, patch))
      setState({ ...state, history: { ...previewBase, present } })
    },
    setNoteStyle(patch) {
      if (previewBase) {
        setState({ ...state, history: previewBase })
        previewBase = null
      }
      const target = selectedTarget()
      if (!target) return
      const current = canvas()
      const next = setNoteStyle(current, target, patch)
      if (next === current) return
      setState({ ...state, history: record(ops.replaceCanvas(live(), next)) })
    },
    previewNoteStyle(patch) {
      const target = selectedTarget()
      if (!target) return
      previewBase ??= state.history
      const base = previewBase.present
      const current = ops.findCanvas(base, state.canvasId)
      if (!current) return
      const present = ops.replaceCanvas(base, setNoteStyle(current, target, patch))
      setState({ ...state, history: { ...previewBase, present } })
    },
    switchCanvas(canvasId) {
      const target = ops.findCanvas(live(), canvasId)
      if (!target || canvasId === state.canvasId) return
      setState({ ...state, canvasId, selectedId: target.rootId, selectedRelationId: null, connecting: false, editingId: null })
    },
    addCanvas() {
      const { file: next, canvasId } = ops.addCanvas(live(), NEW_ROOT_TEXT)
      apply(next, ops.findCanvas(next, canvasId)!.rootId, null, canvasId)
    },
    renameCanvas(canvasId, title) {
      const next = ops.renameCanvas(live(), canvasId, title)
      applyOutside(next)
    },
    deleteCanvas(canvasId) {
      const file = live()
      const next = ops.deleteCanvas(file, canvasId)
      if (next === file) return
      if (canvasId !== state.canvasId) {
        applyOutside(next)
        return
      }
      const target = neighborCanvas(file, next, canvasId)
      apply(next, target.rootId, null, target.id)
    },
    goTo({ canvasId, nodeId }) {
      const target = ops.findCanvas(live(), canvasId)
      if (!target) return 'missing-canvas'
      if (nodeId && !target.nodes[nodeId]) {
        setState({ ...state, canvasId, selectedId: target.rootId, selectedRelationId: null, connecting: false, editingId: null, focusId: target.rootId })
        return 'missing-node'
      }
      const focusId = nodeId ?? target.rootId
      const expanded = ops.expandAncestors(target, focusId)
      if (expanded === target) setState({ ...state, canvasId, selectedId: focusId, selectedRelationId: null, connecting: false, editingId: null, focusId })
      else {
        setState({
          ...state,
          history: record(ops.replaceCanvas(live(), expanded), canvasId, focusId),
          canvasId,
          selectedId: focusId,
          selectedRelationId: null,
          connecting: false,
          editingId: null,
          focusId,
        })
      }
      return 'ok'
    },
    reveal(target) {
      const current = canvas()
      const relation = target.kind === 'relation' ? relationsOf(current)[target.id] : undefined
      if (target.kind === 'node' ? !current.nodes[target.id] : !relation) return
      const expanded = expandedTo(current, target)
      const selectedId = relation ? null : target.id
      const selectedRelationId = relation ? relation.id : null
      if (expanded === current) {
        setState({ ...state, selectedId, selectedRelationId, connecting: false, editingId: null, focusId: target.id })
        return
      }
      previewBase = null
      setState({
        ...state,
        history: record(ops.replaceCanvas(live(), expanded), state.canvasId, selectedId),
        canvasId: state.canvasId,
        selectedId,
        selectedRelationId,
        connecting: false,
        editingId: null,
        focusId: target.id,
      })
    },
    expandTo(target) {
      commitNoteDisplay(expandedTo(canvas(), target))
    },
    clearFocus() {
      if (state.focusId !== null) setState({ ...state, focusId: null })
    },
    undo() {
      if (state.document && documentEditor?.move('undo')) return
      commitDocument()
      moveInHistory('undo')
    },
    redo() {
      if (state.document && documentEditor?.move('redo')) return
      commitDocument()
      moveInHistory('redo')
    },
    loadFile(next) {
      const [first] = next.canvases
      previewBase = null
      setState({
        history: history.createHistory(next),
        canvasId: first.id,
        selectedId: first.rootId,
        moving: false,
        moveTargetId: null,
        widthPicks: null,
        selectedRelationId: null,
        connecting: false,
        editingId: null,
        focusId: null,
        session: null,
        settled: null,
        document: null,
      })
    },
    applyRemote(next) {
      const target = ops.findCanvas(next, state.canvasId) ?? next.canvases[0]
      const selectedId = state.selectedId && target.nodes[state.selectedId] ? state.selectedId : target.rootId
      previewBase = null
      setState({
        ...state,
        moving: false,
        moveTargetId: null,
        history: history.rebase(state.history, next),
        canvasId: target.id,
        selectedId,
        selectedRelationId: null,
        connecting: false,
        editingId: null,
        focusId: null,
        session: null,
      })
    },
    setTitle(title) {
      const present = ops.renameFile(state.history.present, title)
      if (present === state.history.present) return
      setState({ ...state, history: { ...state.history, present } })
    },
    organize(change) {
      setState({ ...state, history: { ...state.history, present: change(state.history.present) } })
    },
  }
  return savingDocument(store)
}
