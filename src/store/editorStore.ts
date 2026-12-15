import type { ClipNode, ClipRelation } from '../core/clipboardTree'
import { collectTags, insertTrees } from '../core/clipboardTree'
import { replaceTree } from '../core/replaceTree'
import type { Canvas, Layout, MindFile, NodeStyle, Segment, TagTypeStyle } from '../core/model'
import type { CanvasTarget } from '../core/linkSyntax'
import { canvasWithinLimit } from '../core/nodeLimit'
import * as ops from '../core/operations'
import type { History } from './history'
import * as history from './history'
import type { RelationPatch } from '../core/relations'
import { addRelation, deleteRelation, relationsOf, updateRelation } from '../core/relations'
import type { NoteTarget } from '../core/note'
import { setNote, setNoteStyle, setNoteType } from '../core/note'
import { updateContentWithNote, updateRelationWithNote } from '../core/noteLines'
import { canvasTargets, isNoteShown, setEditingNoteShown, setNoteShown, toggleSubtree, toggleSubtreeAll } from '../core/noteDisplay'
import type { NoteTypeSettings } from '../core/noteTypes'
import { DEFAULT_NOTE_TYPE_SETTINGS } from '../core/noteTypes'
import * as tags from '../core/tags'
import * as tagTypes from '../core/tagTypes'
import { DEFAULT_PALETTE } from '../core/palette'

/** 新畫布與新檔案的根節點文字 */
export const NEW_ROOT_TEXT = '中心主題'

export interface EditorState {
  history: History<MindFile>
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
  stopEditing(): void
  addChild(): void
  addSibling(): void
  /**
   * 刪除選取的節點（含分支與連到它們的關聯線）或選取的關聯線；
   * 之後改選下一個同層節點，selectPrevious 時改選上一個，都沒有就選父節點
   */
  deleteSelected(selectPrevious?: boolean): void
  selectRelation(id: string): void
  /** 從選取的節點進入連線模式 */
  startConnecting(): void
  cancelConnecting(): void
  /** 連線模式中點選目標節點：建立關聯線並選取它；點自己時不建立，仍在連線模式 */
  connectTo(targetId: string): void
  /** 修改一條關聯線（把手、標籤、樣式），算一步並選取它；沒有變化時不新增紀錄 */
  updateRelation(id: string, patch: RelationPatch): void
  /** 結束關聯線標籤的編輯：編輯面板內容的 `>` 行存成備註，和標籤一起算一步並選取這條線 */
  updateRelationWithNote(id: string, edited: Segment[]): void
  /** 預覽關聯線的修改（例如拖曳選色器），不新增復原紀錄；之後的 updateRelation 以預覽前為基準 */
  previewRelation(id: string, patch: RelationPatch): void
  /** 貼上分支為 parentId 的子節點並選取第一個 */
  pasteChildren(parentId: string, trees: ClipNode[], relations?: ClipRelation[]): void
  /** 以新的節點樹取代目前畫布（一步復原）；超過節點上限時不套用並回傳 false */
  replaceTree(root: ClipNode): boolean
  updateContent(id: string, content: Segment[]): void
  /** 結束編輯：編輯區的 `>` 行拆成備註，和節點文字一起算一步；都沒有改變時只結束編輯 */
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
  clearFocus(): void
  undo(): void
  redo(): void
  /** 開啟另一個檔案：重設復原紀錄，顯示第一個畫布 */
  loadFile(file: MindFile): void
  /** 套用其他裝置的修改：重設復原紀錄，保留仍存在的畫布與選取 */
  applyRemote(file: MindFile): void
  /** 修改目前檔案標題，不納入復原紀錄 */
  setTitle(title: string): void
  /** 修改目前檔案的所屬資料夾或釘選，不納入復原紀錄（復原、重做時維持修改後的狀態） */
  organize(change: (file: MindFile) => MindFile): void
}

export function currentFile(state: EditorState): MindFile {
  return state.history.present
}

export function currentCanvas(state: EditorState): Canvas {
  const file = currentFile(state)
  return ops.findCanvas(file, state.canvasId) ?? file.canvases[0]
}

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

/** 復原／重做後要顯示的畫布：有變動的畫布優先，否則維持目前畫布，目前畫布不在了就顯示相鄰的 */
function canvasAfterHistoryMove(before: MindFile, after: MindFile, canvasId: string): Canvas {
  const previous = new Map(before.canvases.map((canvas) => [canvas.id, canvas]))
  const changed = after.canvases.find((canvas) => previous.get(canvas.id) !== canvas)
  return changed ?? ops.findCanvas(after, canvasId) ?? neighborCanvas(before, after, canvasId)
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

  const setState = (value: EditorState) => {
    const next = normalize(value)
    if (next === state) return
    state = next
    listeners.forEach((listener) => listener())
  }

  const apply = (
    next: MindFile,
    selectedId = state.selectedId,
    editingId: string | null = null,
    canvasId = state.canvasId,
    selectedRelationId: string | null = null,
  ) => {
    previewBase = null
    setState({
      ...state,
      history: history.commit(state.history, next),
      canvasId,
      selectedId,
      moving: false,
      moveTargetId: null,
      widthPicks: null,
      selectedRelationId,
      connecting: false,
      editingId,
      focusId: state.focusId,
    })
  }

  const canvas = () => currentCanvas(state)

  /** 預覽樣式前的復原紀錄；setStyle 以它為基準 */
  let previewBase: History<MindFile> | null = null

  /** 套用目前畫布的修改（base 為修改前已更新的檔案，例如新增了標籤）；都沒變時不新增紀錄 */
  /** 備註顯示：只改畫布，選取與編輯狀態不變 */
  /** 選取的關聯線或節點 */
  const selectedTarget = (): NoteTarget | null =>
    state.selectedRelationId
      ? { kind: 'relation', id: state.selectedRelationId }
      : state.selectedId
        ? { kind: 'node', id: state.selectedId }
        : null

  const commitNoteDisplay = (next: Canvas) => {
    if (next === canvas()) return
    previewBase = null
    setState({ ...state, history: history.commit(state.history, ops.replaceCanvas(currentFile(state), next)) })
  }

  const applyCanvas = (
    next: Canvas,
    selectedId = state.selectedId,
    editingId: string | null = null,
    base: MindFile = currentFile(state),
  ): boolean => {
    const current = canvas()
    if (next === current) return true
    if (!canvasWithinLimit(next) && Object.keys(next.nodes).length > Object.keys(current.nodes).length) {
      onNodeLimit?.()
      return false
    }
    apply(ops.replaceCanvas(base, next), selectedId, editingId)
    return true
  }

  /** 依名稱對應分支中的標籤，沒有的新增到檔案 */
  const resolveClipTags = (trees: ClipNode[], now: number) =>
    tags.resolveTags(currentFile(state), collectTags(trees), tagColors(), now)

  /** 套用整個檔案的修改（例如標籤清單），保留選取；檔案沒變時不新增紀錄 */
  const applyFile = (next: MindFile) => {
    if (next !== currentFile(state)) apply(next, state.selectedId, null, state.canvasId, state.selectedRelationId)
  }

  const stopEditing = () => {
    if (state.editingId === null) return
    setState({ ...state, editingId: null })
  }

  const moveInHistory = (h: History<MindFile>) => {
    if (h === state.history) return
    previewBase = null
    const target = canvasAfterHistoryMove(state.history.present, h.present, state.canvasId)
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

  return {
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
      if (state.selectedId) applyCanvas(ops.setNodeWidth(canvas(), [state.selectedId], undefined))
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
      setState({ ...state, selectedId: id, selectedRelationId: null, connecting: false, moving: false, moveTargetId: null, editingId: id })
    },
    selectRelation(id) {
      if (!relationsOf(canvas())[id]) return
      setState({ ...state, selectedId: null, selectedRelationId: id, connecting: false, moving: false, moveTargetId: null, editingId: null })
    },
    startConnecting() {
      if (!state.selectedId || state.connecting || Object.keys(currentCanvas(state).nodes).length < 2) return
      setState({ ...state, connecting: true, moving: false, moveTargetId: null, editingId: null })
    },
    cancelConnecting() {
      if (state.connecting) setState({ ...state, connecting: false })
    },
    connectTo(targetId) {
      const { selectedId } = state
      if (!state.connecting || !selectedId || targetId === selectedId) return
      const { canvas: next, relationId } = addRelation(canvas(), selectedId, targetId)
      if (relationId) apply(ops.replaceCanvas(currentFile(state), next), null, null, state.canvasId, relationId)
    },
    updateRelation(id, patch) {
      if (previewBase) {
        setState({ ...state, history: previewBase })
        previewBase = null
      }
      const current = canvas()
      const next = updateRelation(current, id, patch)
      if (next === current) {
        if (state.selectedRelationId !== id) setState({ ...state, selectedId: null, selectedRelationId: id, connecting: false, editingId: null })
        return
      }
      apply(ops.replaceCanvas(currentFile(state), next), null, null, state.canvasId, id)
    },
    updateRelationWithNote(id, edited) {
      const current = canvas()
      const next = updateRelationWithNote(current, id, edited)
      if (next === current) {
        if (state.selectedRelationId !== id) setState({ ...state, selectedId: null, selectedRelationId: id, connecting: false, editingId: null })
        return
      }
      apply(ops.replaceCanvas(currentFile(state), next), null, null, state.canvasId, id)
    },
    previewRelation(id, patch) {
      previewBase ??= state.history
      const base = previewBase.present
      const current = ops.findCanvas(base, state.canvasId)
      if (!current) return
      const present = ops.replaceCanvas(base, updateRelation(current, id, patch))
      setState({ ...state, history: { ...previewBase, present } })
    },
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
    replaceTree(root) {
      const now = Date.now()
      const { file: base, idOf } = resolveClipTags([root], now)
      const next = replaceTree(canvas(), root, now, idOf)
      return applyCanvas(next, state.selectedId && next.nodes[state.selectedId] ? state.selectedId : next.rootId, null, base)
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
      const next = updateContentWithNote(canvas(), id, edited)
      if (next === canvas()) {
        stopEditing()
        return
      }
      applyCanvas(next)
    },
    setNote(target, note, canvasId = state.canvasId) {
      const current = ops.findCanvas(currentFile(state), canvasId)
      if (!current) return
      const next = setNote(current, target, note)
      if (next === current) return
      previewBase = null
      setState({ ...state, history: history.commit(state.history, ops.replaceCanvas(currentFile(state), next)) })
    },
    setNoteType(target, typeId, canvasId = state.canvasId) {
      const current = ops.findCanvas(currentFile(state), canvasId)
      if (!current) return
      const next = setNoteType(current, target, typeId)
      if (next === current) return
      previewBase = null
      setState({ ...state, history: history.commit(state.history, ops.replaceCanvas(currentFile(state), next)) })
    },
    addTag(nodeId, name, color) {
      applyFile(tags.addTagByName(currentFile(state), state.canvasId, nodeId, name, color))
    },
    setNodeTag(nodeId, tagId, on) {
      applyFile(tags.setNodeTag(currentFile(state), state.canvasId, nodeId, tagId, on))
    },
    renameTag(tagId, name) {
      applyFile(tags.renameTag(currentFile(state), tagId, name))
    },
    recolorTag(tagId, color) {
      applyFile(tags.recolorTag(currentFile(state), tagId, color))
    },
    deleteTag(tagId) {
      applyFile(tags.deleteTag(currentFile(state), tagId))
    },
    addTagType(name) {
      const added = tagTypes.addTagType(currentFile(state), name)
      if (added) applyFile(added.file)
      return added !== null
    },
    renameTagType(typeId, name) {
      const file = currentFile(state)
      const type = tagTypes.tagTypesOf(file)[typeId]
      const normalized = tagTypes.normalizeTagTypeName(name)
      if (!type || !normalized) return false
      if (normalized === type.name) return true
      const next = tagTypes.renameTagType(file, typeId, normalized)
      applyFile(next)
      return next !== file
    },
    setTagTypeStyle(typeId, patch) {
      applyFile(tagTypes.setTagTypeStyle(currentFile(state), typeId, patch))
    },
    deleteTagType(typeId) {
      applyFile(tagTypes.deleteTagType(currentFile(state), typeId))
    },
    setDefaultTagType(typeId) {
      applyFile(tagTypes.setDefaultTagType(currentFile(state), typeId))
    },
    setTagType(tagId, typeId) {
      applyFile(tagTypes.setTagType(currentFile(state), tagId, typeId))
    },
    moveNode(id, parentId, index) {
      const expanded = ops.setCollapsed(canvas(), parentId, false)
      const next = ops.moveNode(expanded, id, parentId, index)
      if (next !== expanded) applyCanvas(next)
    },
    moveSelected(offset) {
      const { selectedId } = state
      const current = canvas()
      const node = selectedId ? current.nodes[selectedId] : undefined
      if (!node || node.parentId === null) return
      const index = current.nodes[node.parentId].children.indexOf(node.id) + offset
      if (index < 0) return
      const next = ops.moveNode(current, node.id, node.parentId, index)
      if (next !== current) applyCanvas(next)
    },
    setCollapsed(id, collapsed) {
      const next = ops.setCollapsed(canvas(), id, collapsed)
      applyCanvas(next, state.selectedId && isVisible(next, state.selectedId) ? state.selectedId : id)
    },
    setAllCollapsed(collapsed) {
      const next = ops.setAllCollapsed(canvas(), collapsed)
      const { selectedId } = state
      applyCanvas(next, selectedId && !isVisible(next, selectedId) ? firstLevelAncestor(next, selectedId) : selectedId)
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
      applyCanvas(ops.setLayout(canvas(), layout))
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
      setState({ ...state, history: history.commit(state.history, ops.replaceCanvas(currentFile(state), next)) })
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
      const target = ops.findCanvas(currentFile(state), canvasId)
      if (!target || canvasId === state.canvasId) return
      setState({ ...state, canvasId, selectedId: target.rootId, selectedRelationId: null, connecting: false, editingId: null })
    },
    addCanvas() {
      const { file: next, canvasId } = ops.addCanvas(currentFile(state), NEW_ROOT_TEXT)
      apply(next, ops.findCanvas(next, canvasId)!.rootId, null, canvasId)
    },
    renameCanvas(canvasId, title) {
      const next = ops.renameCanvas(currentFile(state), canvasId, title)
      if (next !== currentFile(state)) apply(next)
    },
    deleteCanvas(canvasId) {
      const file = currentFile(state)
      const next = ops.deleteCanvas(file, canvasId)
      if (next === file) return
      if (canvasId !== state.canvasId) {
        apply(next)
        return
      }
      const target = neighborCanvas(file, next, canvasId)
      apply(next, target.rootId, null, target.id)
    },
    goTo({ canvasId, nodeId }) {
      const target = ops.findCanvas(currentFile(state), canvasId)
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
          history: history.commit(state.history, ops.replaceCanvas(currentFile(state), expanded)),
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
      const ends = relation ? [relation.sourceId, relation.targetId] : [target.id]
      const expanded = ends.reduce((result, id) => ops.expandAncestors(result, id), current)
      const selectedId = relation ? null : target.id
      const selectedRelationId = relation ? relation.id : null
      if (expanded === current) {
        setState({ ...state, selectedId, selectedRelationId, connecting: false, editingId: null, focusId: target.id })
        return
      }
      previewBase = null
      setState({
        ...state,
        history: history.commit(state.history, ops.replaceCanvas(currentFile(state), expanded)),
        canvasId: state.canvasId,
        selectedId,
        selectedRelationId,
        connecting: false,
        editingId: null,
        focusId: target.id,
      })
    },
    clearFocus() {
      if (state.focusId !== null) setState({ ...state, focusId: null })
    },
    undo() {
      moveInHistory(history.undo(state.history))
    },
    redo() {
      moveInHistory(history.redo(state.history))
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
        history: history.createHistory(next),
        canvasId: target.id,
        selectedId,
        selectedRelationId: null,
        connecting: false,
        editingId: null,
        focusId: null,
      })
    },
    setTitle(title) {
      const present = ops.renameFile(state.history.present, title)
      if (present === state.history.present) return
      const retitle = (f: MindFile) => ({ ...f, title })
      setState({
        ...state,
        history: {
          past: state.history.past.map(retitle),
          present,
          future: state.history.future.map(retitle),
        },
      })
    },
    organize(change) {
      const present = change(state.history.present)
      const keep = (f: MindFile): MindFile => {
        const next: MindFile = { ...f }
        delete next.folderId
        delete next.pinned
        delete next.organizedAt
        if (present.folderId !== undefined) next.folderId = present.folderId
        if (present.pinned) next.pinned = true
        if (present.organizedAt !== undefined) next.organizedAt = present.organizedAt
        return next
      }
      setState({
        ...state,
        history: { past: state.history.past.map(keep), present, future: state.history.future.map(keep) },
      })
    },
  }
}
