import { largestFreeArea, resolveEditLock } from '../core/editLock'
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { CSSProperties, Dispatch, ReactNode, MouseEvent as ReactMouseEvent, PointerEvent as ReactPointerEvent, SetStateAction } from 'react'
import { flushSync } from 'react-dom'
import type { DropTarget } from '../core/dropTarget'
import { findDropTarget } from '../core/dropTarget'
import { besideAreaOf, besidePanelRect, showBesidePanel } from '../core/besidePanel'
import { placeBeside } from '../core/besidePlacement'
import type { BesideSide } from '../core/editWay'
import type { Size } from '../core/layout'
import { computeLayout } from '../core/layout'
import { isNoteShown } from '../core/noteDisplay'
import type { BorderStyle, Canvas, MindNode, Segment } from '../core/model'
import { withEditingFormula } from '../core/latexContext'
import { formulaToText, textToFormula } from '../core/plainTextFormula'
import type { RelationPatch } from '../core/relations'
import { relationsOf } from '../core/relations'
import type { Rect, RelationCurve } from '../core/relationPath'
import { arrowPath, controlFrom, curvePath, nearestT, pointAt, relationCurve } from '../core/relationPath'
import type { NodeBox } from '../core/layout'
import type { FocusViewMove, Point, ViewCenter, ViewSize, Viewport } from '../core/viewport'
import { centerAt, easeViewport, ensureVisible, focusViewport, MAX_SCALE, MIN_SCALE, pinch, viewCenter, viewportAt, zoomAt } from '../core/viewport'
import { ActionButton } from './page/ActionButton'
import { NodeActionBar, RelationActionBar } from './actions/ActionBar'
import { PickPrompt } from './actions/PickPrompt'
import { ToolbarEditor } from './actions/ToolbarEditor'
import type { ItemActions } from './actions/useItemActions'
import { moveToTarget } from './canvasActions'
import { Icon } from './Icon'
import type { FileSummary } from '../storage/storage'
import type { EditorStore } from '../store/editorStore'
import { currentCanvas, currentFile, currentLive } from '../store/editorStore'
import { sortedTags, styledNodeTags } from '../core/tags'
import { defaultTagTypeId, tagTypesOf, typeOfTag } from '../core/tagTypes'
import type { CanvasTarget } from '../core/linkSyntax'
import { canvasLinkUrl, formatLink, parseCanvasLink, sourceLinkLabel } from '../core/linkSyntax'
import type { HitDescription, SearchHit } from '../core/search'
import { describeNode, isSearchActive, searchCanvas } from '../core/search'
import { canvasSearchActions } from './search/searchActions'
import type { SearchAction } from './search/searchActions'
import type { LinkPickControls } from './search/LinkPick'
import { SearchBox } from './search/SearchBox'
import { linkRows, rowIdOf, searchRows, markedRow } from './search/searchRows'
import { useSearchFiles } from './search/useSearchFiles'
import type { SearchState } from './search/searchState'
import { withClosed, withLinkPick } from './search/searchState'
import { TagChips } from './TagChips'
import { inputTag } from './tags/inputTag'
import { useEditorState } from '../store/useEditor'
import {
  clearDraft,
  commitEditing,
  currentDraft,
  focusEditing,
  inputEditor,
  moveEditing,
  publishDraft,
  registerEditAtEnd,
  registerEditor,
  registerEscapeLayer,
  saveEditing,
} from './editorBridge'
import { isMobile } from './mobile'
import type { ContentPos } from './contentDom'
import type { LinkTarget } from './contentEditor'
import { contentPosAt, formulaView, rangeFromPoint } from './contentDom'
import { useEditPlace } from './edit/useEditPlace'
import { renderDraftFormula } from './formula'
import { FormulaRendererProvider } from './formulaRenderer'
import { imageAt, markPickedImage, PICKED_IMAGE_CLASS, pickImage, usePickedImage } from './pickedImage'
import { ImagePreview } from './ImagePreview'
import { followLink, PREVIEW_DELAY_MS } from './followLink'
import { NodeEditor } from './NodeEditor'
import { RelationLabelEditor } from './RelationLabelEditor'
import { RelationLabelPreview } from './RelationLabelPreview'
import { borderOf, FONT_FAMILY, fontSizeOf, framePadding, lineHeightOf, measureNoteBox, nodeFrame, noteBoxClass, noteBoxStyle } from './nodeAppearance'
import { useAnimation, useAnimationStore } from './animationContext'
import { EditLockMenu } from './main/EditLockMenu'
import { useNoteTypes } from './noteTypeContext'
import type { NoteTarget } from '../core/note'
import { resolveNoteStyle } from '../core/note'
import type { LoadImage } from './imageUrl'
import { NodeContent } from './NodeContent'
import { mergeLabelNote, mergeNoteLines, splitNoteLines } from '../core/noteLines'
import { useElementSize } from './useElementSize'
import { useNodeMeasure } from './useNodeMeasure'
import { useShortcuts } from './useShortcuts'
import { useShortcutCommand } from './shortcutCommands'
import { useShortcutKeys, withKey } from './shortcutKeys'

type Gesture =
  | { kind: 'pan'; pointerId: number; start: Point; origin: Viewport; moved: boolean }
  | { kind: 'pinch'; origin: Viewport; from: [Point, Point] }
  | { kind: 'drag'; pointerId: number; nodeId: string; start: Point; active: boolean; touch: boolean }
  | { kind: 'handle'; pointerId: number; relationId: string; end: 'source' | 'target' }
  | { kind: 'label'; pointerId: number; relationId: string; start: Point; moved: boolean; touch: boolean }

interface DropState {
  nodeId: string
  target: DropTarget | null
  /** 指標在畫布上的位置（螢幕座標） */
  point: Point
  /** 開始拖曳時指標相對節點左上角的位置（畫布座標） */
  grab: Point
  touch: boolean
}

const CLICK_TOLERANCE = 3
const DOUBLE_TAP_MS = 300
const VISIBLE_MARGIN = 16
const CONTROLS_RESERVE = 56
/** 上方固定按鈕蓋住畫布的高度；手機有兩列 */
const TOP_RESERVE = { desktop: 74, mobile: 128 }
/** 電腦下方的縮放按鈕與輸入框蓋住畫布的高度；手機見 MOBILE_BOTTOM_RESERVE */
const DESKTOP_BOTTOM_RESERVE = 74
/** 按一下縮小／放大的倍率 */
const ZOOM_STEP = 1.25
const LONG_PRESS_MS = 400
/** 節點旁邊的面板大小；高度為列數最多的那一組加上展開的「自訂」，切換分組時面板不會移動 */
const BESIDE_SIZE = { width: 424, height: 240 }
/** 關聯線多一列（彎度）、有備註時多出切換與說明的高度 */
const BESIDE_EXTRA = { relation: 46, note: 80 }
const BESIDE_GAP = 24
/** 節點上方的動作列（含間距）的高度；畫布移到節點和編輯面板都看得到時一起留出來 */
const BAR_RESERVE = 70
/** 標籤清單的寬度與至少要有的高度；放得下時跟著內容變高 */
const TAG_LIST_SIZE = { width: 290, height: 200 }
const TAG_LIST_GAP = 12
/** 節點上標籤輸入框的大約寬度 */
const TAG_INPUT_WIDTH = 100
/** 關聯線的樣式面板與動作列的間距 */
const BAR_PANEL_GAP = 12
/** 手機底部的動作列或輸入框蓋住畫布的高度 */
const MOBILE_BOTTOM_RESERVE = 88
/** 清單下方的輸入框、間距與邊距的高度 */
const SEARCH_BOX_RESERVE = 72
/** 電腦：輸入框的寬度（使用中較寬）、與畫布邊緣的距離、與縮放按鈕的間距 */
const BOX_WIDTH = 380
/** 排在縮放按鈕右邊時至少要有的寬度，不足時縮成按鈕 */
const BOX_MIN_WIDTH = 340
/** 畫布比這個窄時，置中按鈕只有圖示，讓輸入框的按鈕放得下 */
const NARROW_CANVAS = 440
const BOX_OPEN_WIDTH = 520
/** 縮成「搜尋」按鈕時的寬度；放不下時只有圖示 */
const BOX_BUTTON_WIDTH = 86
const BOX_MARGIN = 16
const BOX_GAP = 12
/** 下方的輸入框與點選提示、手機底部的動作列；電腦的左右位置另外計算 */
const BOTTOM_SLOT =
  'mind-controls absolute bottom-4 z-6 cursor-default mobile:inset-x-3 mobile:bottom-[calc(--spacing(4.5)+env(safe-area-inset-bottom))]'
/** 拖曳時分支上下的容許範圍（螢幕座標） */
const DROP_MARGIN = 32
/** 拖曳時沒有子節點的節點，往子節點方向的有效距離（螢幕座標） */
const DROP_LEAF_REACH = 120
/** 手機拖曳預覽與手指的間距（螢幕座標），避免被手指遮住 */
const GHOST_LIFT = 24
/** 點圖片或連結後等這段時間沒有變成雙擊（進入編輯）才開預覽或連結 */
/** 在連線模式中點節點之後，這段時間內的雙擊不進入編輯 */
const DOUBLE_CLICK_GUARD_MS = 600
/** 關聯線箭頭大小（畫布座標） */
const ARROW_SIZE = 9
/** 收合按鈕與節點（含節點外的標籤）的距離：不蓋住節點與選取框，節點整塊都能點選與拖曳 */
const TOGGLE_GAP = 5
/** 關聯線標籤的高度（px），對應標籤的 leading-5 */
const RELATION_LABEL_HEIGHT = 20
/** 結束編輯、恢復編輯前的位置後，這段時間內畫布大小改變（面板關閉、手機鍵盤收起）不移動畫面 */
const RETURN_SETTLE_MS = 1000
/** 編輯中、面板在旁邊時的標籤：上緣到線上那一點的距離（半個標籤高加上框線） */
const LABEL_PREVIEW_OFFSET = RELATION_LABEL_HEIGHT / 2 + 1
/** 關聯線可點選的寬度（畫布座標） */
const RELATION_HIT_WIDTH = 14
/** 關聯線圖層超出節點範圍的留白，讓往外彎的線也能點選 */
const RELATION_LAYER_PAD = 2000
/** 關聯線線型對應的虛線樣式 */
const DASH: Record<BorderStyle, string | undefined> = { solid: undefined, dashed: '6 4', dotted: '0.5 5' }
/** 把手的半徑與可拖曳範圍（畫布座標） */
const HANDLE_RADIUS = 5
const HANDLE_HIT_RADIUS = 14

/** 曲線的範圍（一定在起點、控制點、終點圍成的範圍內）；可以加上兩端的節點 */
function curveBounds(curve: RelationCurve, ends: readonly Rect[] = []): Rect {
  const points = [curve.start, curve.c1, curve.c2, curve.end]
  const xs = [...ends.flatMap((r) => [r.x, r.x + r.width]), ...points.map((p) => p.x)]
  const ys = [...ends.flatMap((r) => [r.y, r.y + r.height]), ...points.map((p) => p.y)]
  const x = Math.min(...xs)
  const y = Math.min(...ys)
  return { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y }
}

/** 所有節點的外框範圍 */
function boundsOf(boxes: Record<string, NodeBox>): Rect {
  const list = Object.values(boxes)
  const minX = Math.min(...list.map((b) => b.x))
  const minY = Math.min(...list.map((b) => b.y))
  const maxX = Math.max(...list.map((b) => b.x + b.width))
  const maxY = Math.max(...list.map((b) => b.y + b.height))
  return { x: minX, y: minY, width: maxX - minX, height: maxY - minY }
}

function edgePath(parent: NodeBox, child: NodeBox): string {
  const startY = parent.y + parent.height / 2
  const endY = child.y + child.height / 2
  const startX = child.side === 'left' ? parent.x : parent.x + parent.width
  const endX = child.side === 'left' ? child.x + child.width : child.x
  const midX = (startX + endX) / 2
  return `M ${startX} ${startY} C ${midX} ${startY}, ${midX} ${endY}, ${endX} ${endY}`
}

/** 節點旁邊的面板：style 為樣式面板，避開子節點；tags 為標籤清單，緊接在節點下方 */
export interface BesidePanel {
  kind: 'style' | 'tags'
  render: (style: CSSProperties) => ReactNode
}

/** 編輯中的節點或關聯線旁邊的編輯面板；panel 的位置由畫布以 CSS 變數 --beside-* 設定 */
export interface BesideEdit {
  side: BesideSide
  size: Size
  panel: HTMLElement | null
}

export interface SearchSources {
  actions: readonly SearchAction[]
  listFiles: () => Promise<FileSummary[]>
  onOpenFile: (id: string) => void
}

interface Props {
  store: EditorStore
  loadImage: LoadImage
  saveImage: (blob: Blob) => Promise<string>
  bottomInset?: number
  /** 畫面位置、縮放或大小改變時通知 */
  onViewChange?: (view: ViewCenter) => void
  /** 掛載時的畫面位置；沒有時置中 */
  initialView?: ViewCenter
  /** 選取的節點或關聯線的動作 */
  actions: ItemActions
  /** 樣式或標籤開啟中：手機底部的動作列換成面板 */
  panelOpen: boolean
  search: SearchState
  /** 輸入框可以執行的其他動作，以及可以開啟的檔案 */
  searchSources: SearchSources
  onSearchChange: Dispatch<SetStateAction<SearchState>>
  /** 顯示在選取的節點或關聯線旁邊的面板；沒有選取，或正在拖曳、點選目標時不顯示 */
  beside?: BesidePanel
  /** 編輯面板在編輯的項目旁邊：項目顯示結果，只在面板打字 */
  editBeside?: BesideEdit
  /** 浮動的編輯面板在視窗中的範圍；鎖定置中時避開它 */
  editCover?: Rect
  /** 貼標籤時顯示在選取的節點上的輸入框 */
  tagInput?: ReactNode
}

export function MindMapCanvas({ store, loadImage, saveImage, bottomInset = 0, onViewChange, initialView, actions, panelOpen, search, searchSources, onSearchChange, beside, editBeside, editCover, tagInput }: Props) {
  const state = useEditorState(store)
  const canvas = currentCanvas(state)
  const { tags: fileTags, tagTypes, defaultTagType } = currentFile(state)
  const tagSource = useMemo(() => ({ tags: fileTags, tagTypes, defaultTagType }), [fileTags, tagTypes, defaultTagType])
  const tagInputId = tagInput ? state.selectedId : null
  /** 節點的標籤；貼標籤的節點最後加上輸入框的位置，節點跟著變大 */
  const tagsOfNode = useCallback(
    (node: MindNode) => {
      const tags = styledNodeTags(tagSource, node)
      return node.id === tagInputId ? [...tags, inputTag(tagTypesOf(tagSource)[defaultTagTypeId(tagSource)].style)] : tags
    },
    [tagSource, tagInputId],
  )
  const noteTypes = useNoteTypes()
  const animationStore = useAnimationStore()
  const { editLock: globalLock } = useAnimation()
  /** 這個畫布實際套用的「編輯時節點置中」；手機的面板佔滿畫面，不套用 */
  const lock = isMobile() ? 'none' : resolveEditLock(canvas.editLock, globalLock)
  /** session：每次進入編輯遞增，同一個節點重新進入編輯時也重建編輯器 */
  const [editPos, setEditPos] = useState<{ id: string; pos: ContentPos | null; session: number } | null>(null)
  const editKey = editPos && editPos.id === state.editingId ? `${editPos.id}:${editPos.session}` : state.editingId
  /** 編輯框目前的原始碼；key 為所屬的那次編輯 */
  const [editDraft, setEditDraft] = useState<{ key: string; content: Segment[] } | null>(null)
  if (editDraft && editDraft.key !== editKey) setEditDraft(null)
  const editingNode = state.editingId ? canvas.nodes[state.editingId] : undefined
  const editBesideOn = editBeside !== undefined
  const editingContent = useMemo(() => {
    if (!editingNode) return undefined
    return editDraft?.key === editKey ? editDraft.content : formulaToText(mergeNoteLines(editingNode.content, editingNode.note))
  }, [editingNode, editDraft, editKey])
  /** 面板在節點旁邊時，編輯中的節點顯示的結果；有備註時一律顯示，才看得到正在打的備註 */
  const editFormula = useEditPlace(editBeside !== undefined).formula
  const editPreview = useMemo(() => {
    if (!editBesideOn || !editingNode || !editingContent) return undefined
    const edited = textToFormula(editingContent)
    const { content, note } = splitNoteLines(editFormula ? withEditingFormula(edited, editFormula, editFormula.source) : edited)
    const style = resolveNoteStyle(editingNode, noteTypes)
    return { content, note: note.length > 0 ? { content: note, style, size: measureNoteBox(note, style, editFormula?.latex) } : undefined }
  }, [editBesideOn, editingNode, editingContent, editFormula, noteTypes])
  /** 展開的備註與備註框的樣式、大小；沒有展開時為 undefined */
  const shownNote = (node: MindNode) => {
    if (node.id === state.editingId && editPreview) return editPreview.note
    if (!node.note || !isNoteShown(node)) return undefined
    const style = resolveNoteStyle(node, noteTypes)
    return { content: node.note, style, size: measureNoteBox(node.note, style) }
  }
  /** 編輯中的節點框：顯示結果時和一般節點相同，否則依編輯框的原始碼（含 `>` 行）計算，不另外畫備註框 */
  const editingFrame = useCallback(
    (node: MindNode, source: Segment[]) =>
      editPreview
        ? nodeFrame(node, tagsOfNode(node), editPreview.content, true, editPreview.note?.size, editFormula?.latex)
        : nodeFrame(node, tagsOfNode(node), source, false),
    [editPreview, editFormula, tagsOfNode],
  )
  /** 節點框的排列 */
  const frameOf = (node: MindNode) =>
    node.id === state.editingId && editingContent
      ? editingFrame(node, editingContent)
      : nodeFrame(node, tagsOfNode(node), node.content, true, shownNote(node)?.size)
  const measure = useNodeMeasure(tagsOfNode, noteTypes)
  const boxes = useMemo(() => {
    if (!editingNode || !editingContent) return computeLayout(canvas, measure)
    return computeLayout(canvas, (node) => {
      if (node.id !== editingNode.id) return measure(node)
      const frame = editingFrame(node, editingContent)
      return { ...frame.size, margin: frame.margin }
    })
  }, [canvas, measure, editingNode, editingContent, editingFrame])
  /** 「連結節點」選節點中：點畫布上的節點與線不會換成編輯它 */
  const linking = search.link !== null
  const searching = search.open && isSearchActive(search.query)
  // 搜尋結果依全部展開時的版面排序
  const hits = useMemo(() => {
    if (!searching) return []
    const nodes = Object.fromEntries(Object.entries(canvas.nodes).map(([id, node]) => [id, node.collapsed ? { ...node, collapsed: false } : node]))
    const found = searchCanvas(canvas, search.query, computeLayout({ ...canvas, nodes }, measure))
    return linking ? found.filter((hit) => hit.kind === 'node') : found
  }, [canvas, measure, search.query, searching, linking])
  const hitIds = useMemo(() => new Set(hits.map((hit) => hit.id)), [hits])
  /** 沒有符合的項目變淡；正在編輯的節點除外 */
  const dimmed = (id: string) => searching && !hitIds.has(id) && id !== state.editingId
  const keys = useShortcutKeys()
  const containerRef = useRef<HTMLDivElement>(null)
  const pointersRef = useRef(new Map<number, Point>())
  const gestureRef = useRef<Gesture | null>(null)
  const lastTapRef = useRef<{ id: string; time: number } | null>(null)
  const [viewport, setViewport] = useState<Viewport>({ x: 0, y: 0, scale: 1 })
  const viewportRef = useRef(viewport)
  useLayoutEffect(() => {
    viewportRef.current = viewport
  })
  const animationRef = useRef<number | null>(null)
  /** 動畫進行中要到達的位置 */
  const movingToRef = useRef<Viewport | null>(null)
  const timerRef = useRef<number | null>(null)
  /** 編輯前的縮放與位置，全部編輯完後恢復；沒有編輯，或編輯中自己縮放、拖曳過畫布時為 null */
  const [viewBefore, setViewBefore] = useState<Viewport | null>(null)
  const keepView = useCallback(() => setViewBefore(null), [])
  /** 最近一次點選節點的時間 */
  const clickSelectRef = useRef(-Infinity)
  /** 停止置中動畫（含等待中的置中） */
  const stopAnimation = useCallback(() => {
    movingToRef.current = null
    if (animationRef.current !== null) cancelAnimationFrame(animationRef.current)
    if (timerRef.current !== null) window.clearTimeout(timerRef.current)
    animationRef.current = null
    timerRef.current = null
  }, [])
  useEffect(() => stopAnimation, [stopAnimation])
  const [panning, setPanning] = useState(false)
  /** 手機兩指縮放中，顯示目前的比例 */
  const [pinching, setPinching] = useState(false)
  const [drop, setDrop] = useState<DropState | null>(null)
  const suppressClickRef = useRef(false)
  const longPressRef = useRef<number | null>(null)
  const previewTimerRef = useRef<number | null>(null)
  /** 最近一次在連線模式中點節點的時間；緊接著的雙擊不進入編輯 */
  const connectClickRef = useRef(-Infinity)
  const [preview, setPreview] = useState<string | null>(null)
  /** 連線模式中滑鼠的位置（畫布座標）與指到的節點，用來預覽連線 */
  const [hover, setHover] = useState<{ point: Point; nodeId: string | null } | null>(null)
  const { selectedId, editingId, selectedRelationId, connecting, moving, moveTargetId, widthPicks } = state
  if (!connecting && hover !== null) setHover(null)
  /** 拖曳把手或標籤時尚未送出的修改 */
  const [draft, setDraft] = useState<{ id: string; patch: RelationPatch } | null>(null)
  /** 正在編輯標籤的關聯線 */
  const { session } = state
  const labelEditId = session?.target.kind === 'relation' ? session.target.id : null
  const labelSession = labelEditId === null ? null : session!.id
  /** 手機點兩下線或標籤時進入編輯 */
  const lastRelationTapRef = useRef<{ id: string; time: number } | null>(null)
  /** 按在關聯線上的指標種類（click 事件不一定帶 pointerType） */
  const relationPointerRef = useRef('mouse')
  const dragging = drop !== null

  const cancelLongPress = () => {
    if (longPressRef.current !== null) window.clearTimeout(longPressRef.current)
    longPressRef.current = null
  }

  const cancelPreview = () => {
    if (previewTimerRef.current !== null) window.clearTimeout(previewTimerRef.current)
    previewTimerRef.current = null
  }

  useEffect(() => () => {
    cancelLongPress()
    cancelPreview()
  }, [])

  const startLongPress = (pointerId: number) => {
    cancelLongPress()
    longPressRef.current = window.setTimeout(() => {
      longPressRef.current = null
      const gesture = gestureRef.current
      if (gesture?.kind !== 'drag' || gesture.pointerId !== pointerId || gesture.active) return
      gesture.active = true
      stopAnimation()
      lastTapRef.current = null
      containerRef.current?.setPointerCapture(pointerId)
      navigator.vibrate?.(30)
      setDrop(startDrop(gesture))
    }, LONG_PRESS_MS)
  }

  useEffect(() => {
    if (!dragging) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      e.preventDefault()
      gestureRef.current = null
      setDrop(null)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [dragging])

  /** 進入編輯並把游標放在內容最後（快捷鍵用） */
  const startEditingAtEnd = (id: string) => {
    const node = currentCanvas(store.getState()).nodes[id]
    if (!node) return
    cancelPreview()
    setEditPos((prev) => ({ id, pos: { segment: mergeNoteLines(node.content, node.note).length, offset: 0 }, session: (prev?.session ?? 0) + 1 }))
    store.startEditing(id)
  }

  /** 編輯標籤時：線上的輸入框與編輯面板共用編輯中的內容（標籤接上 > 備註行），結束時一起保存 */
  useEffect(() => {
    if (labelEditId === null || labelSession === null) return
    const relation = relationsOf(currentCanvas(store.getState()))[labelEditId]
    if (!relation) return
    const initial = mergeLabelNote(relation.label, relation.note)
    const target: NoteTarget = { kind: 'relation', id: relation.id }
    const finish = () => {
      if (store.getState().session?.id !== labelSession) return
      const edited = currentDraft() ?? initial
      clearDraft()
      store.updateRelationWithNote(relation.id, edited)
    }
    const unregister = registerEditor({
      commit: finish,
      save: store.saveEditing,
      indent: () => undefined,
      run: (action) => {
        if (action === 'finishEditing') finish()
        else if (action === 'editUndo') moveEditing('undo')
        else if (action === 'editRedo') moveEditing('redo')
      },
      record: (content, edit) => store.recordEdit(target, content, edit),
      move: store.moveEditing,
    })
    publishDraft(initial, {})
    return unregister
  }, [labelEditId, labelSession, store])

  /** 點線上的標籤進入編輯時，游標在標籤文字中的位置；用按鍵進入或點在線上時為 null，放在最後 */
  const [labelCaret, setLabelCaret] = useState<number | null>(null)
  const labelCaretAt = (id: string, e: { clientX: number; clientY: number }): number | null => {
    const text = containerRef.current?.querySelector(`.mind-relation-label[data-relation-id="${id}"] .mind-label-text`)?.firstChild
    const range = rangeFromPoint(e.clientX, e.clientY)
    return text && range?.startContainer === text ? range.startOffset : null
  }

  const startLabelEditing = useCallback(
    (id: string, caret: number | null = null) => {
      // 已在編輯這條線時不重新開始（手機點兩下時也會收到 dblclick）
      const current = store.getState().session
      if (current?.target.kind === 'relation' && current.target.id === id) return
      if (linking) return
      commitEditing()
      setLabelCaret(caret)
      store.startEditingRelation(id)
    },
    [store, linking],
  )

  /** 點關聯線或標籤：選取，編輯中時直接換成編輯這條線；手機在同一條線上點兩下進入編輯標籤 */
  const tapRelation = (id: string, touch: boolean, e: { clientX: number; clientY: number; timeStamp: number }) => {
    const { timeStamp } = e
    if (store.getState().connecting || linking) return
    const editing = store.getState().session
    if (editing) {
      // 已在編輯這條線時沒有換項目，不用記下位置
      if (editing.target.id === id) return
      holdItem(id)
      startLabelEditing(id, labelCaretAt(id, e))
      return
    }
    const last = lastRelationTapRef.current
    if (touch && last && last.id === id && timeStamp - last.time < DOUBLE_TAP_MS) {
      lastRelationTapRef.current = null
      startLabelEditing(id)
      return
    }
    lastRelationTapRef.current = touch ? { id, time: timeStamp } : null
    store.selectRelation(id)
  }

  const openSearch = useCallback(
    () => onSearchChange((prev) => ({ ...prev, open: true, focusRequest: prev.focusRequest + 1 })),
    [onSearchChange],
  )
  /** 手機的編輯面板在選節點時隱藏；先顯示回來，才能把游標放回去 */
  const closeLinkPick = () => flushSync(() => onSearchChange(withClosed))
  // 回到編輯區輸入時結束選節點
  useEffect(() => {
    if (!linking) return
    const onFocusIn = (e: FocusEvent) => {
      if ((e.target as Element).closest('.mind-editor, [contenteditable="true"]')) onSearchChange(withClosed)
    }
    document.addEventListener('focusin', onFocusIn)
    return () => document.removeEventListener('focusin', onFocusIn)
  }, [linking, onSearchChange])
  /** 以 textOf 的結果取代編輯區的連結或選取的文字，游標移到後面 */
  const replaceLink = (textOf: (found: LinkTarget) => string) => {
    closeLinkPick()
    const editor = inputEditor()
    const found = editor?.linkTarget?.()
    if (!found) return
    const insert = textOf(found)
    editor?.applyEdit?.({ from: found.start, to: found.end, insert, caret: found.start + insert.length }, 'other')
  }

  /** 跳到符合的項目：未編輯時選取；編輯中只移動畫面，結束搜尋後才換成編輯它 */
  const visitHit = (hit: SearchHit) => {
    onSearchChange((prev) => ({ ...prev, activeRow: rowIdOf(hit), visitedId: hit.id, jump: prev.jump + 1 }))
    // 選要連結的節點時只移動畫面，不改變心智圖
    if (linking) return
    if (store.getState().session) {
      saveEditing()
      store.expandTo(hit)
    } else store.reveal(hit)
  }
  const stepHit = (offset: 1 | -1) => {
    if (hits.length > 0) visitHit(hits[(hitIndex + offset + hits.length) % hits.length])
  }
  const closeSearch = () => {
    if (linking) {
      closeLinkPick()
      focusEditing()
      return
    }
    const found = hits.find((hit) => hit.id === search.visitedId)
    onSearchChange(withClosed)
    const editing = store.getState().session
    if (!editing) return
    if (!found || found.id === editing.target.id) {
      focusEditing()
      return
    }
    commitEditing()
    store.reveal(found)
    if (found.kind === 'node') startEditingAtEnd(found.id)
    else startLabelEditing(found.id)
  }

  useShortcutCommand('linkNode', () => {
    if (linking) {
      closeSearch()
      return
    }
    const found = inputEditor()?.linkTarget?.()
    if (!found) return false
    onSearchChange((prev) => withLinkPick(prev, { owner: session?.id ?? null, current: parseCanvasLink(found.url), text: found.label }))
  })

  /** 統一寬度的「完成」：選取的節點與點選的節點固定為其中最寬的寬度 */
  const finishUnifyWidth = useCallback(() => {
    const { selectedId: origin, widthPicks: picks } = store.getState()
    if (!origin || !picks || picks.length === 0) return
    const width = Math.max(...[origin, ...picks].map((id) => boxes[id]?.width ?? 0))
    store.finishUnifyWidth(width)
  }, [store, boxes])

  // 編輯中建立關聯線：Esc 先取消連線，再按才結束編輯
  const linkingWhileEditing = connecting && session !== null
  useEffect(() => (linkingWhileEditing ? registerEscapeLayer(store.cancelConnecting) : undefined), [linkingWhileEditing, store])

  useShortcuts(store, boxes, startEditingAtEnd, startLabelEditing, openSearch, finishUnifyWidth)
  // 動作列的「編輯」、加入公式與圖片時以同樣方式進入編輯
  useEffect(() =>
    registerEditAtEnd((id) => {
      if (currentCanvas(store.getState()).nodes[id]) startEditingAtEnd(id)
      else startLabelEditing(id)
    }),
  )

  const center = useCallback(() => {
    const el = containerRef.current
    if (!el) return
    stopAnimation()
    keepView()
    setViewport((v) => ({ ...v, x: el.clientWidth / 2, y: el.clientHeight / 2 }))
  }, [stopAnimation, keepView])

  /** 畫面中央放選取的節點或關聯線的中間，不改變縮放比例與選取 */
  const centerOnScreen = (box: Rect) => {
    stopAnimation()
    keepView()
    setViewport((v) => centerAt(v, box, size))
  }

  const percent = Math.round(viewport.scale * 100)
  const topReserve = isMobile() ? TOP_RESERVE.mobile : TOP_RESERVE.desktop

  const searchFiles = useSearchFiles(searchSources.listFiles, search.open && !linking, currentFile(state).id)
  const rows = !searching
    ? []
    : linking
      ? linkRows(canvas, currentFile(state).canvases, search.query, hits)
      : searchRows({
        canvas,
        query: search.query,
        hits,
        actions: [
          ...canvasSearchActions(store, state, actions, { max: viewport.scale >= MAX_SCALE, min: viewport.scale <= MIN_SCALE, centerNode: selectedId !== null || selectedRelationId !== null }),
          ...searchSources.actions,
        ],
        files: searchFiles,
        onOpenFile: searchSources.onOpenFile,
      })
  const activeRow = markedRow(rows, search.activeRow)
  /** 目前的節點或關聯線；清單收合時從第一個開始 */
  const currentHit = activeRow?.hit ?? (search.expanded ? undefined : hits[0])
  const hitIndex = currentHit ? hits.findIndex((hit) => hit.id === currentHit.id) : -1

  const linkControls = (): LinkPickControls | undefined => {
    const { link } = search
    if (!link) return undefined
    const current = link.current && describeTarget(currentFile(state).canvases, link.current)
    const target = searching ? activeRow?.target : link.current
    const defaultText = (searching ? activeRow?.label : current?.label) ?? ''
    return {
      current,
      text: link.text,
      defaultText,
      onTextChange: (text) => onSearchChange((prev) => ({ ...prev, link: prev.link && { ...prev.link, text } })),
      onSubmit: target
        ? () =>
            replaceLink(({ label, rawLabel }) => {
              const url = canvasLinkUrl(target)
              // 顯示文字沒有改過時沿用原文，保留粗體等格式
              if (link.text.trim() && link.text === label) return `[${sourceLinkLabel(rawLabel)}](${url})`
              return formatLink(link.text.trim() || defaultText, url).replaceAll('$', '\\$')
            })
        : undefined,
      onRemove: () => replaceLink(({ rawLabel }) => rawLabel),
    }
  }

  const zoomStep = (factor: number) => {
    const el = containerRef.current
    if (!el) return
    stopAnimation()
    keepView()
    setViewport((v) => zoomAt(v, factor, { x: el.clientWidth / 2, y: el.clientHeight / 2 }))
  }

  useShortcutCommand('centerView', center)
  useShortcutCommand('tagFilter', () =>
    onSearchChange((prev) => ({ ...prev, open: true, tagMenu: true })),
  )
  useShortcutCommand('zoomIn', () => {
    if (viewport.scale >= MAX_SCALE) return false
    zoomStep(ZOOM_STEP)
  })
  useShortcutCommand('zoomOut', () => {
    if (viewport.scale <= MIN_SCALE) return false
    zoomStep(1 / ZOOM_STEP)
  })

  const initialViewRef = useRef(initialView)

  useLayoutEffect(() => {
    const el = containerRef.current
    const view = initialViewRef.current
    if (el && view) setViewport(viewportAt(view, { width: el.clientWidth, height: el.clientHeight }))
    else center()
  }, [center])

  const [size, setSize] = useState<ViewSize>({ width: 0, height: 0 })

  useLayoutEffect(() => {
    const el = containerRef.current
    if (!el) return
    const observer = new ResizeObserver(() =>
      setSize({ width: el.clientWidth, height: el.clientHeight }),
    )
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    if (size.width > 0) onViewChange?.(viewCenter(viewport, size))
  }, [viewport, size, onViewChange])

  /** 節點框左上角或關聯線標籤在畫布上的位置；沒有顯示時為 undefined */
  const positionOf = (id: string): Point | undefined => {
    if (boxes[id]) return boxes[id]
    const relation = relationsOf(canvas)[id]
    const source = relation && boxes[relation.sourceId]
    const target = relation && boxes[relation.targetId]
    return source && target ? pointAt(relationCurve(source, target, relation), relation.labelPosition ?? 0.5) : undefined
  }

  /** 編輯中點其他節點或關聯線標籤時記下它的位置：換成編輯它之後版面改變，畫面跟著平移，讓點的項目留在游標下 */
  const [held, setHeld] = useState<{ id: string; at: Point; session: string } | null>(null)
  if (held && held.session !== session?.id) {
    setHeld(null)
    const now = positionOf(held.id)
    if (now) setViewport((v) => ({ ...v, x: v.x + (held.at.x - now.x) * v.scale, y: v.y + (held.at.y - now.y) * v.scale }))
  }
  const holdItem = (id: string) => {
    const at = positionOf(id)
    if (session && at) setHeld({ id, at: { x: at.x, y: at.y }, session: session.id })
  }
  /** 編輯中按畫布與畫布上的按鈕時，焦點與游標留在編輯區 */
  const keepEditingFocus = (e: ReactMouseEvent) => {
    if (session && !(e.target as Element).closest('.mind-editor, input, textarea, [contenteditable="true"]')) e.preventDefault()
  }

  /** 可見區域：扣掉手機底部的動作列、面板與鍵盤；電腦下方的按鈕只在移到看得到時扣掉（controlsReserve），置中以整個畫面為準 */
  const bottomReserve = isMobile() ? Math.max(MOBILE_BOTTOM_RESERVE, bottomInset) : bottomInset
  const controlsReserve = isMobile() ? 0 : DESKTOP_BOTTOM_RESERVE
  const visible: ViewSize = { width: size.width, height: Math.max(0, size.height - bottomReserve) }
  const [centerRequest, setCenterRequest] = useState<{ box: Rect; visible: ViewSize; selecting: boolean; editing: boolean; move?: FocusViewMove; belowBars?: boolean; locked?: { scale: boolean; cover?: Rect } } | { restore: Viewport } | { besideOnly: true } | null>(null)

  // 進入編輯時記下縮放與位置；換成編輯其他項目時不變，全部編輯完後恢復
  const isEditing = session !== null
  const [wasEditing, setWasEditing] = useState(isEditing)
  /** 剛恢復編輯前的位置時選取的項目 */
  const [returnedTo, setReturnedTo] = useState<{ id: string | null } | null>(null)
  if (isEditing !== wasEditing) {
    setWasEditing(isEditing)
    setViewBefore(isEditing ? viewport : null)
    setReturnedTo(null)
  }
  // 進入編輯時畫面還在移動：以移動的終點為編輯前的位置
  const arrivingRef = useRef<Viewport | null>(null)
  useLayoutEffect(() => {
    if (isEditing) arrivingRef.current = movingToRef.current
  }, [isEditing])
  const staying = wasEditing && !isEditing && lock === 'stay'
  const returning = wasEditing && !isEditing && !staying ? viewBefore : null
  useEffect(() => {
    if (!returnedTo) return
    const timer = window.setTimeout(() => setReturnedTo(null), RETURN_SETTLE_MS)
    return () => window.clearTimeout(timer)
  }, [returnedTo])

  // 選取或編輯的節點改變、可見區域改變時依「畫面移動」設定移動（進入編輯時依設定縮放）；掛載時只記下目前狀態，保留還原的畫面位置
  const currentId = editingId ?? (moving ? moveTargetId : null) ?? selectedId
  const currentBox = currentId ? boxes[currentId] : undefined
  const currentKey =
    currentBox && size.width > 0 ? `${currentId}:${editingId ? 'edit' : 'select'}:${size.width}x${size.height}:${bottomInset}` : null
  const [centeredKey, setCenteredKey] = useState<string | null | undefined>(undefined)
  if (size.width > 0 && currentKey !== centeredKey) {
    setCenteredKey(currentKey)
    const settled = staying || returning !== null || (!isEditing && returnedTo !== null && returnedTo.id === currentId)
    if (!settled && currentBox && centeredKey !== undefined && !(search.open && currentId === currentHit?.id)) setCenterRequest({ box: currentBox, visible, selecting: !editingId, editing: !!editingId })
  }

  if (staying) setReturnedTo({ id: currentId })
  if (returning) {
    setReturnedTo({ id: currentId })
    setCenterRequest({ restore: returning })
  }

  // 畫布左側的面板開關時，畫布的左緣移動；停在編輯時的畫面要跟著平移，節點才留在原處
  const editingLeft = useRef<number | null>(null)
  useLayoutEffect(() => {
    if (isEditing) editingLeft.current = containerRef.current!.getBoundingClientRect().left
  })
  useLayoutEffect(() => {
    const before = editingLeft.current
    if (isEditing || before === null) return
    editingLeft.current = null
    const left = containerRef.current!.getBoundingClientRect().left
    if (lock === 'stay' && left !== before) setViewport((v) => ({ ...v, x: v.x + before - left }))
  }, [isEditing, lock])

  /** 編輯面板旁邊的項目（畫布座標）：節點（含節點外的標籤），或關聯線的標籤；沒有標籤時為線上的一點 */
  const [measureLabel, labelSize] = useElementSize()
  const editAnchor = ((): Rect | undefined => {
    if (!editBeside || !session) return undefined
    const box = editingId ? boxes[editingId] : undefined
    if (box) {
      const { margin } = frameOf(canvas.nodes[editingId!])
      return { x: box.x - margin.left, y: box.y - margin.top, width: box.width + margin.left + margin.right, height: box.height + margin.top + margin.bottom }
    }
    const at = labelEditId ? positionOf(labelEditId) : undefined
    if (!at) return undefined
    const { width, height } = labelSize ?? { width: 0, height: 0 }
    return { x: at.x - width / 2, y: labelSize ? at.y - LABEL_PREVIEW_OFFSET : at.y, width, height }
  })()
  const besideArea = besideAreaOf(size, topReserve)
  /** 平移到編輯的項目與旁邊的編輯面板都看得到；面板不在旁邊時不動 */
  const showEditBeside = (from: Viewport) =>
    editAnchor && editBeside && size.width > 0 ? showBesidePanel(from, editAnchor, editBeside.side, editBeside.size, besideArea, BAR_RESERVE) : from
  const showEditBesideRef = useRef(showEditBeside)
  useLayoutEffect(() => {
    showEditBesideRef.current = showEditBeside
  })
  // 面板移到項目旁邊、換成編輯其他項目，或畫布大小改變時
  const besideKey = editAnchor && editBeside && size.width > 0 ? `${session!.id}:${editBeside.side}:${size.width}x${size.height}` : null
  const [shownBeside, setShownBeside] = useState<string | null>(null)
  if (besideKey !== shownBeside) {
    setShownBeside(besideKey)
    // 進入節點的編輯時，和「畫面移動」一起處理
    if (besideKey && currentKey === centeredKey) setCenterRequest({ besideOnly: true })
  }
  /** 鎖定時置中的項目：編輯中的節點，或關聯線的標籤 */
  const lockedId = lock !== 'none' && session ? (editingId ?? labelEditId) : null
  const lockedAt = lockedId ? positionOf(lockedId) : undefined
  const lockedBox: Rect | undefined = lockedId ? (boxes[lockedId] ?? (lockedAt && { ...lockedAt, width: 0, height: 0 })) : undefined
  // 換項目、畫布大小或版面改變、面板改成浮動時重新置中；打字讓節點變大時不重新置中
  const lockKey =
    lockedBox && size.width > 0 ? `${session!.id}:${lockedId}:${size.width}x${size.height}:${bottomInset}:${canvas.layout}:${editCover ? 'floating' : ''}` : null
  const [lockState, setLockState] = useState<{ key: string | null; session: string | null }>({ key: null, session: null })
  if (size.width > 0 && lockKey !== lockState.key) {
    setLockState({ key: lockKey, session: session?.id ?? null })
    // 編輯中才改成鎖定時只置中，不改變縮放
    const toggled = lockState.key === null && lockState.session === session?.id
    if (lockedBox) setCenterRequest({ box: lockedBox, visible, selecting: false, editing: true, locked: { scale: !!editingId && !toggled, cover: editCover } })
  } else if (size.width > 0 && lockState.session !== (session?.id ?? null)) setLockState({ key: lockKey, session: session?.id ?? null })

  // 打字後項目變大或移動時；自己移動過畫布後不再跟著移動
  const grownKey = editAnchor && viewBefore ? `${editAnchor.x}:${editAnchor.y}:${editAnchor.width}:${editAnchor.height}` : null
  const grownFor = useRef<string | null>(null)
  useLayoutEffect(() => {
    const same = grownFor.current === besideKey
    grownFor.current = besideKey
    // 動畫進行中時，動畫的終點會跟著調整
    if (same && grownKey && animationRef.current === null && timerRef.current === null) setViewport(showEditBesideRef.current)
  }, [grownKey, besideKey])

  // 跳轉連結後把目標節點移到畫面中央
  const { focusId } = state
  const focusRelation = focusId && !boxes[focusId] ? relationsOf(canvas)[focusId] : undefined
  const focusEnds = focusRelation ? [boxes[focusRelation.sourceId], boxes[focusRelation.targetId]] : []
  const focusPoint =
    focusRelation && focusEnds[0] && focusEnds[1]
      ? pointAt(relationCurve(focusEnds[0], focusEnds[1], focusRelation), focusRelation.labelPosition ?? 0.5)
      : undefined
  const focusBox: Rect | undefined = focusId
    ? (boxes[focusId] ?? (focusPoint ? { ...focusPoint, width: 0, height: 0 } : undefined))
    : undefined
  const [centeredFocus, setCenteredFocus] = useState<string | null>(null)
  if (focusId === null && centeredFocus !== null) setCenteredFocus(null)
  if (focusId !== null && focusId !== centeredFocus && focusBox && size.width > 0) {
    setCenteredFocus(focusId)
    if (!search.open || focusId !== currentHit?.id) setCenterRequest({ box: focusBox, visible, selecting: false, editing: false })
  }
  useEffect(() => {
    if (centeredFocus !== null) store.clearFocus()
  }, [centeredFocus, store])

  // 搜尋：目前的項目移到畫面中央；清單展開時移到清單上方空間的中央
  const [listRef, listSize] = useElementSize()
  const currentAt = currentHit && positionOf(currentHit.id)
  const searchCover = search.expanded && listSize ? listSize.height + SEARCH_BOX_RESERVE : isMobile() ? MOBILE_BOTTOM_RESERVE : 0
  const searchKey =
    currentHit && currentAt && size.width > 0 && !(search.expanded && !listSize)
      ? `${currentHit.id}:${search.jump}:${searchCover}:${size.width}x${size.height}`
      : null
  const [centeredSearch, setCenteredSearch] = useState<string | null>(null)
  if (searchKey !== centeredSearch) {
    setCenteredSearch(searchKey)
    if (searchKey && currentAt) {
      const box = boxes[currentHit!.id] ?? { ...currentAt, width: 0, height: 0 }
      const area = { width: size.width, height: Math.max(0, size.height - searchCover) }
      setCenterRequest({ box, visible: area, selecting: false, editing: false, move: 'center', belowBars: search.expanded })
    }
  }

  // 點選節點後等雙擊的時間過去才置中，避免第二下點到移走的位置
  useEffect(() => {
    if (!centerRequest) return
    stopAnimation()
    const motion = animationStore.getState()
    const run = () => {
      const from = viewportRef.current
      const focused = (): Viewport => {
        if ('restore' in centerRequest) return arrivingRef.current ?? centerRequest.restore
        if ('besideOnly' in centerRequest) return from
        const zoom = motion.editScaleEnabled ? motion.editScalePercent / 100 : undefined
        const { locked } = centerRequest
        if (locked) {
          const origin = containerRef.current!.getBoundingClientRect()
          const cover = locked.cover && { ...locked.cover, x: locked.cover.x - origin.left, y: locked.cover.y - origin.top }
          const area = largestFreeArea(centerRequest.visible, cover)
          const zoomed = focusViewport(from, centerRequest.box, area, { move: 'none', margin: 0, scale: locked.scale ? zoom : undefined })
          const centered = centerAt(zoomed, centerRequest.box, area)
          return { ...centered, x: centered.x + area.x, y: centered.y + area.y }
        }
        const move = centerRequest.move ?? motion.focusMove
        return focusViewport(from, centerRequest.box, centerRequest.visible, {
          move,
          // 置中以整個畫面為準；上方空間較少時（手機、結果清單展開）與只移到看得到時，避開上方的按鈕
          top: move === 'visible' || isMobile() || centerRequest.belowBars ? topReserve : 0,
          bottom: controlsReserve,
          margin: VISIBLE_MARGIN,
          scale: centerRequest.editing ? zoom : undefined,
        })
      }
      const base = focused()
      const withPanel = 'besideOnly' in centerRequest || ('editing' in centerRequest && centerRequest.editing)
      const target = () => (withPanel ? showEditBesideRef.current(base) : base)
      if (!motion.enabled || motion.durationMs === 0) {
        setViewport(target())
        return
      }
      movingToRef.current = target()
      const start = performance.now()
      const step = (now: number) => {
        const progress = (now - start) / motion.durationMs
        setViewport(easeViewport(from, target(), progress))
        animationRef.current = progress < 1 ? requestAnimationFrame(step) : null
        if (progress >= 1) movingToRef.current = null
      }
      animationRef.current = requestAnimationFrame(step)
    }
    const clickWait = 'selecting' in centerRequest && centerRequest.selecting ? Math.max(0, clickSelectRef.current + DOUBLE_TAP_MS - performance.now()) : 0
    const wait = clickWait + (motion.enabled ? motion.delayMs : 0)
    if (wait > 0) {
      timerRef.current = window.setTimeout(() => {
        timerRef.current = null
        run()
      }, wait)
    } else run()
  }, [centerRequest, stopAnimation, animationStore, topReserve, controlsReserve])

  // 切換版面後畫面回到中心主題；編輯中時讓編輯的項目留在畫面內
  const [shownLayout, setShownLayout] = useState(canvas.layout)
  if (shownLayout !== canvas.layout) {
    setShownLayout(canvas.layout)
    // 節點的位置都改變了，結束編輯後不恢復原本的位置；旁邊的編輯面板重新移到看得到
    setViewBefore(null)
    setShownBeside(null)
    const editingAt = session && positionOf(session.target.id)
    const editingBox = editingAt && { width: 0, height: 0, ...editingAt }
    setViewport((v) => {
      const centered = { x: size.width / 2, y: size.height / 2, scale: editingBox ? v.scale : 1 }
      return editingBox ? ensureVisible(centered, editingBox, visible, VISIBLE_MARGIN, topReserve, controlsReserve) : centered
    })
  }
  useEffect(() => stopAnimation, [canvas.layout, stopAnimation])

  /** 節點上的標籤輸入框（在同一位置標籤的最後面） */
  const tagInputBox = (): Rect | undefined => {
    const box = tagInputId ? boxes[tagInputId] : undefined
    if (!box) return undefined
    const placement = tagTypesOf(tagSource)[defaultTagTypeId(tagSource)].style.placement
    const { x, y, width, height } = frameOf(canvas.nodes[tagInputId!]).groups.find((group) => group.placement === placement)!.rect
    const inputWidth = Math.min(width, TAG_INPUT_WIDTH)
    return { x: box.x + x + width - inputWidth, y: box.y + y, width: inputWidth, height }
  }

  // 貼標籤時輸入框保持在畫面內；手機面板開著時，選取的關聯線（兩端節點的範圍）移到面板上方
  const revealRelation = !editingId && bottomInset > 0 && selectedRelationId ? relationsOf(canvas)[selectedRelationId] : undefined
  const revealEnds = revealRelation ? [boxes[revealRelation.sourceId], boxes[revealRelation.targetId]] : []
  const revealBox: Rect | undefined =
    revealRelation && revealEnds[0] && revealEnds[1]
      ? curveBounds(relationCurve(revealEnds[0], revealEnds[1], revealRelation), revealEnds)
      : tagInputBox()
  const revealKey =
    revealBox && size.width > 0
      ? `${selectedRelationId ?? tagInputId}:${revealBox.x}:${revealBox.width}:${revealBox.y}:${revealBox.height}:${size.width}x${size.height}:${bottomInset}`
      : null
  const [revealedKey, setRevealedKey] = useState<string | null>(null)
  if (revealKey !== revealedKey) {
    setRevealedKey(revealKey)
    if (revealBox) {
      const reveal = { width: size.width, height: size.height - Math.max(CONTROLS_RESERVE, bottomInset) }
      setViewport((v) => ensureVisible(v, revealBox, reveal, VISIBLE_MARGIN, topReserve))
    }
  }

  useEffect(() => {
    const el = containerRef.current
    if (!el) return
    const onWheel = (e: WheelEvent) => {
      // 節點旁邊的面板自己捲動
      if ((e.target as Element).closest('[data-panel]')) return
      e.preventDefault()
      stopAnimation()
      keepView()
      const rect = el.getBoundingClientRect()
      const point = { x: e.clientX - rect.left, y: e.clientY - rect.top }
      setViewport((v) => zoomAt(v, Math.exp(-e.deltaY * 0.0015), point))
    }
    const preventGesture = (e: Event) => e.preventDefault()
    el.addEventListener('wheel', onWheel, { passive: false })
    el.addEventListener('gesturestart', preventGesture)
    return () => {
      el.removeEventListener('wheel', onWheel)
      el.removeEventListener('gesturestart', preventGesture)
    }
  }, [stopAnimation, keepView])

  const localPoint = (e: ReactPointerEvent): Point => {
    const rect = containerRef.current!.getBoundingClientRect()
    return { x: e.clientX - rect.left, y: e.clientY - rect.top }
  }

  const toWorld = (point: Point): Point => ({
    x: (point.x - viewport.x) / viewport.scale,
    y: (point.y - viewport.y) / viewport.scale,
  })

  const startDrop = (gesture: { nodeId: string; start: Point; touch: boolean }): DropState => {
    const box = boxes[gesture.nodeId]
    const world = toWorld(gesture.start)
    return {
      nodeId: gesture.nodeId,
      target: null,
      point: gesture.start,
      grab: { x: world.x - box.x, y: world.y - box.y },
      touch: gesture.touch,
    }
  }

  const firstTwoPointers = (): [Point, Point] => {
    const [a, b] = pointersRef.current.values()
    return [a, b]
  }

  const onPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return
    const target = e.target as Element
    if (target.closest('.mind-toggle, .mind-editor, .mind-controls, .mind-relation, .mind-note-icon, .mind-note-box')) return
    suppressClickRef.current = false
    // 搜尋中點畫布：收起鍵盤；還沒輸入時結束搜尋
    if (search.open && document.activeElement instanceof HTMLInputElement && (isMobile() || !searching)) document.activeElement.blur()
    const pointers = pointersRef.current
    const handle = target.closest<SVGElement>('.mind-relation-handle')
    const label = target.closest<HTMLElement>('.mind-relation-label')
    if ((handle || label) && pointers.size === 0 && !connecting) {
      pointers.set(e.pointerId, localPoint(e))
      // 標籤開始拖曳後才接手滑鼠事件，否則雙擊會落在畫布上，標籤收不到
      if (handle) e.currentTarget.setPointerCapture(e.pointerId)
      gestureRef.current = handle
        ? { kind: 'handle', pointerId: e.pointerId, relationId: handle.dataset.relationId!, end: handle.dataset.end as 'source' | 'target' }
        : { kind: 'label', pointerId: e.pointerId, relationId: label!.dataset.relationId!, start: localPoint(e), moved: false, touch: e.pointerType === 'touch' }
      return
    }
    pointers.set(e.pointerId, localPoint(e))
    const current = gestureRef.current
    if (current?.kind === 'drag' && current.active) return
    const nodeElement = target.closest<HTMLElement>('.mind-node')
    if (pointers.size === 1 && nodeElement && e.pointerType !== 'pen' && !connecting && !moving && !widthPicks) {
      const nodeId = nodeElement.dataset.id!
      gestureRef.current = {
        kind: 'drag',
        pointerId: e.pointerId,
        nodeId,
        start: localPoint(e),
        active: false,
        touch: e.pointerType === 'touch',
      }
      if (e.pointerType === 'touch') startLongPress(e.pointerId)
    } else if (pointers.size === 2) {
      cancelLongPress()
      stopAnimation()
      gestureRef.current = { kind: 'pinch', origin: viewport, from: firstTwoPointers() }
      setPinching(true)
      setPanning(false)
    } else if (pointers.size === 1 && !target.closest('.mind-node')) {
      e.currentTarget.setPointerCapture(e.pointerId)
      stopAnimation()
      gestureRef.current = {
        kind: 'pan',
        pointerId: e.pointerId,
        start: localPoint(e),
        origin: viewport,
        moved: false,
      }
      setPanning(true)
    }
  }

  const onPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (connecting && e.pointerType === 'mouse') {
      const nodeId = (e.target as Element).closest<HTMLElement>('.mind-node')?.dataset.id ?? null
      setHover({ point: toWorld(localPoint(e)), nodeId })
    }
    const pointers = pointersRef.current
    if (!pointers.has(e.pointerId)) return
    const point = localPoint(e)
    pointers.set(e.pointerId, point)
    const gesture = gestureRef.current
    if (gesture?.kind === 'handle' && gesture.pointerId === e.pointerId) {
      const relation = relationsOf(canvas)[gesture.relationId]
      const box = relation && boxes[gesture.end === 'source' ? relation.sourceId : relation.targetId]
      if (!box) return
      const control = controlFrom(box, toWorld(point))
      setDraft((prev) => ({
        id: gesture.relationId,
        patch: { ...(prev?.id === gesture.relationId ? prev.patch : {}), [gesture.end === 'source' ? 'sourceControl' : 'targetControl']: control },
      }))
    } else if (gesture?.kind === 'label' && gesture.pointerId === e.pointerId) {
      if (!gesture.moved && Math.abs(point.x - gesture.start.x) + Math.abs(point.y - gesture.start.y) <= CLICK_TOLERANCE) return
      if (!gesture.moved) e.currentTarget.setPointerCapture(e.pointerId)
      gesture.moved = true
      const relation = relationsOf(canvas)[gesture.relationId]
      const source = relation && boxes[relation.sourceId]
      const target = relation && boxes[relation.targetId]
      if (!source || !target) return
      setDraft({ id: gesture.relationId, patch: { labelPosition: nearestT(relationCurve(source, target, relation), toWorld(point)) } })
    } else if (gesture?.kind === 'pinch' && pointers.size >= 2) {
      keepView()
      setViewport(pinch(gesture.origin, gesture.from, firstTwoPointers()))
    } else if (gesture?.kind === 'pan' && gesture.pointerId === e.pointerId) {
      const dx = point.x - gesture.start.x
      const dy = point.y - gesture.start.y
      if (Math.abs(dx) + Math.abs(dy) > CLICK_TOLERANCE) gesture.moved = true
      if (gesture.moved) keepView()
      setViewport({ ...gesture.origin, x: gesture.origin.x + dx, y: gesture.origin.y + dy })
    } else if (gesture?.kind === 'drag' && gesture.pointerId === e.pointerId) {
      const dx = point.x - gesture.start.x
      const dy = point.y - gesture.start.y
      if (!gesture.active) {
        if (Math.abs(dx) + Math.abs(dy) <= CLICK_TOLERANCE) return
        if (e.pointerType !== 'mouse') {
          cancelLongPress()
          gestureRef.current = null
          return
        }
        gesture.active = true
        stopAnimation()
        e.currentTarget.setPointerCapture(e.pointerId)
      }
      const base = drop ?? startDrop(gesture)
      setDrop({ ...base, point, target: findDropTarget(canvas, boxes, gesture.nodeId, toWorld(point), {
        margin: DROP_MARGIN / viewport.scale,
        leafReach: DROP_LEAF_REACH / viewport.scale,
      }) })
    }
  }

  const onPointerEnd = (e: ReactPointerEvent<HTMLDivElement>) => {
    const pointers = pointersRef.current
    if (!pointers.delete(e.pointerId)) return
    const gesture = gestureRef.current
    if ((gesture?.kind === 'handle' || gesture?.kind === 'label') && gesture.pointerId === e.pointerId) {
      const moved = gesture.kind === 'handle' || gesture.moved
      if (e.type === 'pointerup') {
        if (moved && draft?.id === gesture.relationId) store.updateRelation(gesture.relationId, draft.patch)
        else if (!moved) tapRelation(gesture.relationId, gesture.touch, e)
      }
      gestureRef.current = null
      setDraft(null)
    } else if (gesture?.kind === 'pan' && gesture.pointerId === e.pointerId) {
      if (!gesture.moved && e.type === 'pointerup') {
        if (store.getState().connecting) {
          store.cancelConnecting()
        } else if (store.getState().moving) {
          store.cancelMoving()
        } else if (store.getState().widthPicks) {
          // 統一寬度中點空白處沒有作用（按「取消」或 Esc 離開）
        } else if (store.getState().session) {
          // 編輯中點空白處不結束編輯
          saveEditing()
        } else {
          store.select(null)
        }
      }
      gestureRef.current = null
      setPanning(false)
    } else if (gesture?.kind === 'pinch' && pointers.size < 2) {
      gestureRef.current = null
      setPinching(false)
    } else if (gesture?.kind === 'drag' && gesture.pointerId === e.pointerId) {
      cancelLongPress()
      if (gesture.active) {
        suppressClickRef.current = true
        const target = drop?.target
        if (e.type === 'pointerup' && target) store.moveNode(gesture.nodeId, target.parentId, target.index)
      }
      gestureRef.current = null
      setDrop(null)
    }
  }

  /** 記錄點擊位置對應的內容位置，編輯器出現後依此放游標 */
  const startEditingAt = (id: string, e: { clientX: number; clientY: number; currentTarget: Element }) => {
    if (linking || (editPreview && store.getState().editingId === id)) return
    const pos = e.currentTarget instanceof HTMLElement ? contentPosAt(e.currentTarget, e.clientX, e.clientY) : null
    cancelPreview()
    commitEditing()
    setEditPos((prev) => ({ id, pos, session: (prev?.session ?? 0) + 1 }))
    store.startEditing(id)
  }


  const onNodePointerUp = (e: ReactPointerEvent<HTMLDivElement>, id: string) => {
    if (e.pointerType !== 'touch') return
    const { connecting: lining, moving: choosing, widthPicks: picking } = store.getState()
    if (lining || choosing || picking || linking) {
      lastTapRef.current = null
      return
    }
    const last = lastTapRef.current
    const gesture = gestureRef.current
    if (gesture?.kind === 'pinch' || (gesture?.kind === 'drag' && gesture.active)) {
      lastTapRef.current = null
    } else if (last && last.id === id && e.timeStamp - last.time < DOUBLE_TAP_MS) {
      lastTapRef.current = null
      startEditingAt(id, e)
    } else {
      lastTapRef.current = { id, time: e.timeStamp }
    }
  }

  /** 面板在節點旁邊時，點編輯中的節點上的圖片就在面板調整它；點其他地方結束調整 */
  const pickedImage = usePickedImage()
  const editingImages = () =>
    editPreview ? [...containerRef.current!.querySelectorAll(`.mind-node[data-id="${editingId}"] .mind-image, [data-note-of="${editingId}"] .mind-image`)] : []
  useEffect(() => {
    if (editPreview) markPickedImage(editingImages(), pickedImage)
  })
  const pickEditingImage = (e: ReactMouseEvent) => {
    if (!editPreview) return
    const index = imageAt(editingImages(), e.target)
    if (index === null && pickedImage !== null) focusEditing()
    pickImage(index)
  }

  const onNodeClick = (e: ReactMouseEvent, id: string) => {
    if (suppressClickRef.current) {
      suppressClickRef.current = false
      return
    }
    const current = store.getState()
    if (current.connecting) {
      connectClickRef.current = e.timeStamp
      store.connectTo(id)
      return
    }
    if (current.moving) {
      connectClickRef.current = e.timeStamp
      moveToTarget(store, id)
      return
    }
    if (current.widthPicks) {
      connectClickRef.current = e.timeStamp
      store.toggleWidthPick(id)
      return
    }
    if (linking) {
      const hit = hits.find((item) => item.id === id)
      if (hit) visitHit(hit)
      return
    }
    if (current.editingId === id) {
      pickEditingImage(e)
      return
    }
    if (current.session) {
      // 編輯中直接換成編輯點的節點；點在圖片或連結上也一樣
      holdItem(id)
      startEditingAt(id, e)
      return
    }
    clickSelectRef.current = e.timeStamp
    store.select(id)
    const target = e.target as Element
    const assetId = target.closest<HTMLElement>('.mind-image')?.dataset.assetId
    const href = target.closest<HTMLElement>('.mind-link')?.dataset.href
    cancelPreview()
    if ((assetId || href) && e.detail <= 1) {
      previewTimerRef.current = window.setTimeout(() => {
        previewTimerRef.current = null
        if (store.getState().editingId !== null) return
        if (assetId) setPreview(assetId)
        else if (href) followLink(store, href)
      }, PREVIEW_DELAY_MS)
    }
  }

    /** 選取有備註的節點或線並進入編輯（備註在編輯區最後的 > 行） */
  const editNote = (target: NoteTarget) => {
    if (linking) return
    holdItem(target.id)
    commitEditing()
    if (target.kind === 'node') startEditingAtEnd(target.id)
    else startLabelEditing(target.id)
  }

  /** 點備註框：未編輯時點連結直接跳轉；其他情況進入該節點或線的編輯 */
  const openNoteBox = (e: ReactMouseEvent, target: NoteTarget) => {
    e.stopPropagation()
    if (editPreview && target.id === editingId) {
      pickEditingImage(e)
      return
    }
    const href = (e.target as Element).closest<HTMLElement>('.mind-link')?.dataset.href
    if (href && !store.getState().session) {
      followLink(store, href)
      return
    }
    editNote(target)
  }

  /** 節點或備註框的內容；編輯中的節點的結果，還沒打完的公式顯示方式同編輯面板的渲染結果 */
  const renderContent = (content: Segment[], editing: boolean) => {
    const view = <NodeContent content={content} loadImage={loadImage} />
    if (!editing || !editFormula) return view
    return (
      <FormulaRendererProvider value={(latex, display) => formulaView(latex, display, latex === editFormula.latex ? renderDraftFormula : undefined)}>{view}</FormulaRendererProvider>
    )
  }

  const nodeClass = (id: string) => {
    const shape = canvas.nodes[id].style.shape ?? 'rounded'
    const root = boxes[id].side === 'root'
    const underline = shape === 'underline'
    const border = underline ? 'border-x-0 border-t-0 border-b border-solid' : 'border'
    const borderColor = root ? 'border-node-root' : underline ? 'border-muted' : 'border-line'
    const background = underline ? 'bg-transparent' : root ? 'bg-node-root' : 'bg-white'
    const color = root ? (underline ? 'text-node-root' : 'text-white') : ''
    const radius = shape === 'rounded' ? 'rounded-md' : shape === 'ellipse' ? 'rounded-ellipse' : 'rounded-none'
    const wrap = canvas.nodes[id].width === undefined ? 'whitespace-pre' : 'whitespace-pre-wrap [overflow-wrap:anywhere]'
    return `mind-node absolute box-border cursor-default px-3 py-1.5 ${wrap} [&_.mind-image]:cursor-zoom-in ${border} ${borderColor} ${background} ${radius} ${color}`
  }

  const nodeState = (id: string) => nodeOutline(id) + (dimmed(id) && drop?.nodeId !== id ? ' opacity-30' : '')

  const nodeOutline = (id: string) =>
    drop?.target?.parentId === id
      ? ' outline-2 outline-offset-3 outline-dashed outline-accent'
      : drop?.nodeId === id
        ? ' opacity-50 outline-2 outline-offset-2 outline-dashed outline-muted'
        : id === currentHit?.id
          ? ' outline-3 outline-offset-2 outline-accent'
          : hitIds.has(id)
            ? ' outline-1 outline-accent'
          : (moving && id === moveTargetId) || widthPicks?.includes(id)
            ? ' outline-2 outline-offset-3 outline-dashed outline-accent'
            : id === selectedId
              ? ' outline-2 outline-offset-2 outline-accent'
              : ''

  const nodeStyle = (id: string, x: number, y: number) => {
    const node = canvas.nodes[id]
    const box = boxes[id]
    const fontSize = fontSizeOf(node)
    return {
      left: x,
      top: y,
      width: box.width,
      height: box.height,
      padding: framePadding(node, frameOf(node)),
      fontSize,
      lineHeight: `${lineHeightOf(fontSize)}px`,
      textAlign: node.style.align ?? 'center',
      background: node.style.background,
      color: node.style.color,
      ...borderOf(node),
    }
  }

  const relations = relationsOf(canvas)
  const sourceBox = connecting && selectedId ? boxes[selectedId] : undefined
  const previewTarget: Rect | undefined =
    sourceBox && hover
      ? hover.nodeId && hover.nodeId !== selectedId && boxes[hover.nodeId]
        ? boxes[hover.nodeId]
        : { x: hover.point.x, y: hover.point.y, width: 0, height: 0 }
      : undefined
  const previewCurve = sourceBox && previewTarget ? relationCurve(sourceBox, previewTarget) : null
  const layer = Object.keys(boxes).length > 0 ? boundsOf(boxes) : { x: 0, y: 0, width: 0, height: 0 }
  const layerBox = {
    x: layer.x - RELATION_LAYER_PAD,
    y: layer.y - RELATION_LAYER_PAD,
    width: layer.width + RELATION_LAYER_PAD * 2,
    height: layer.height + RELATION_LAYER_PAD * 2,
  }
  const shapes = Object.values(relations).flatMap((stored) => {
    const relation = draft?.id === stored.id ? { ...stored, ...draft.patch } : stored
    const source = boxes[relation.sourceId]
    const target = boxes[relation.targetId]
    // 任一端被收合隱藏時不顯示
    if (!source || !target) return []
    const curve = relationCurve(source, target, relation)
    return [{ relation, curve, d: curvePath(curve), selected: relation.id === selectedRelationId }]
  })
  const layerProps = {
    className: 'pointer-events-none absolute',
    style: { left: layerBox.x, top: layerBox.y, width: layerBox.width, height: layerBox.height },
    viewBox: `${layerBox.x} ${layerBox.y} ${layerBox.width} ${layerBox.height}`,
  }
  const relationLayer = (
    <svg {...layerProps}>
      {shapes.map(({ relation, curve, d, selected }) => {
        // 自訂顏色時選取仍用原本的顏色，以加粗與把手表示選取
        const { color, arrow = 'target', lineStyle = 'dashed' } = relation.style
        const current = relation.id === currentHit?.id
        const marked = selected || hitIds.has(relation.id)
        const stroke = color ? '' : marked ? 'stroke-accent' : 'stroke-muted'
        const fill = color ? '' : marked ? 'fill-accent' : 'fill-muted'
        const dash = DASH[lineStyle]
        return (
          <g key={relation.id} data-relation-id={relation.id} className={dimmed(relation.id) ? 'opacity-30' : undefined}>
            <path
              className={`fill-none ${stroke} ${current ? 'stroke-5' : selected ? 'stroke-3' : 'stroke-2'}`}
              style={{ stroke: color, strokeDasharray: dash, strokeLinecap: lineStyle === 'dotted' ? 'round' : undefined }}
              d={d}
            />
            {(arrow === 'target' || arrow === 'both') && (
              <path className={fill} style={{ fill: color }} d={arrowPath(curve.end, curve.c2, ARROW_SIZE)} />
            )}
            {(arrow === 'source' || arrow === 'both') && (
              <path className={fill} style={{ fill: color }} d={arrowPath(curve.start, curve.c1, ARROW_SIZE)} />
            )}
            <path
              className="mind-relation cursor-pointer fill-none stroke-transparent [pointer-events:stroke]"
              style={{ strokeWidth: RELATION_HIT_WIDTH }}
              d={d}
              onPointerDown={(e) => {
                relationPointerRef.current = e.pointerType
              }}
              onClick={(e) => tapRelation(relation.id, relationPointerRef.current === 'touch', e)}
              onDoubleClick={() => {
                if (!store.getState().connecting) startLabelEditing(relation.id)
              }}
            />
          </g>
        )
      })}
      {previewCurve && (
        <g>
          <path className="fill-none stroke-accent stroke-2 [stroke-dasharray:6_4]" d={curvePath(previewCurve)} />
          <path className="fill-accent" d={arrowPath(previewCurve.end, previewCurve.c2, ARROW_SIZE)} />
        </g>
      )}
    </svg>
  )
  const selectedShape = shapes.find((shape) => shape.selected)
  const picking = connecting || moving || widthPicks !== null
  const toScreen = (rect: Rect): Rect => ({
    x: viewport.x + rect.x * viewport.scale,
    y: viewport.y + rect.y * viewport.scale,
    width: rect.width * viewport.scale,
    height: rect.height * viewport.scale,
  })
  const selectedBox = selectedId ? boxes[selectedId] : undefined
  /** 「節點置中」的位置：選取的節點，或關聯線的中間 */
  const selectedCenter: Rect | undefined = selectedBox ?? (selectedShape && { ...pointAt(selectedShape.curve, 0.5), width: 0, height: 0 })
  const centerSelected = () => {
    if (!selectedCenter) return false
    centerOnScreen(selectedCenter)
  }
  useShortcutCommand('centerNode', centerSelected)
  /** 完全移出畫面 */
  const offScreen = (rect: Rect) => {
    const { x, y, width, height } = toScreen(rect)
    return x > size.width || y > size.height || x + width < 0 || y + height < 0
  }
  /** 節點旁邊的動作列與面板可以放的範圍（螢幕座標） */
  const besideBottom = besideArea.y + besideArea.height
  /** 編輯面板在項目旁邊時的範圍；動作列與樣式面板避開它 */
  const editPanelRect = editAnchor && editBeside && size.width > 0 ? besidePanelRect(toScreen(editAnchor), editBeside.side, editBeside.size, besideArea) : null
  const editPanels = editPanelRect ? [editPanelRect] : []
  useLayoutEffect(() => {
    if (!editBeside?.panel || !editPanelRect) return
    const { style } = editBeside.panel
    style.setProperty('--beside-x', `${editPanelRect.x}px`)
    style.setProperty('--beside-y', `${editPanelRect.y}px`)
    style.setProperty('--beside-width', `${editPanelRect.width}px`)
    style.setProperty('--beside-height', `${editPanelRect.height}px`)
  })
  /** 選取的節點要避開的子節點；關聯線為兩端的節點 */
  const avoidBoxes = selectedBox
    ? canvas.nodes[selectedId!].children.flatMap((id) => boxes[id] ?? [])
    : selectedShape
      ? [boxes[selectedShape.relation.sourceId], boxes[selectedShape.relation.targetId]]
      : []

  const [measureBar, barSize] = useElementSize()
  /** 編輯工具列中：動作列留在原位，蓋住其他功能 */
  const toolbarEditing = actions.toolbar.editing && selectedBox !== undefined
  /** 搜尋中選取節點時不顯示，結束搜尋後才出現 */
  const barShown =
    (selectedBox !== undefined || selectedShape !== undefined) && !picking && !dragging && (!search.open || toolbarEditing) && size.width > 0
  /** 電腦動作列的位置：節點上方（避開子節點）、關聯線旁邊；項目完全移出畫面時不顯示 */
  const barRect = (): Rect | null => {
    if (!barShown || !barSize || isMobile()) return null
    const target = selectedBox ?? curveBounds(selectedShape!.curve)
    if (offScreen(target) && !toolbarEditing) return null
    const anchor = toScreen(target)
    const at = placeBeside({
      anchor,
      avoid: [...avoidBoxes.map(toScreen), ...editPanels],
      others: Object.values(boxes).map(toScreen),
      size: barSize,
      area: besideArea,
      gap: BESIDE_GAP,
      prefer: selectedBox ? 'above' : 'right',
      align: 'center',
    })
    return { ...at, ...barSize }
  }
  /** 編輯工具列時，拖曳動作期間固定的位置 */
  const [heldBar, setHeldBar] = useState<{ rect: Rect | null } | null>(null)
  const [toolbarDragging, setToolbarDragging] = useState(false)
  if (toolbarDragging !== (heldBar !== null)) setHeldBar(toolbarDragging ? { rect: barRect() } : null)
  const barAt = heldBar ? heldBar.rect : barRect()
  /** 節點旁邊的面板的位置：樣式面板避開動作列與子節點（關聯線開在動作列下方），也盡量不蓋住其他節點 */
  const besideStyle = (): CSSProperties | null => {
    if (!beside || size.width === 0 || dragging || picking) return null
    const box = selectedBox
    const target = box ?? (selectedShape && curveBounds(selectedShape.curve))
    if (!target) return null
    const bottom = besideBottom
    const area = besideArea
    const bar = [...(barAt ? [barAt] : []), ...editPanels]
    if (beside.kind === 'tags') {
      if (!box) return null
      const { margin } = frameOf(canvas.nodes[selectedId!])
      const anchor = toScreen({
        x: box.x - margin.left,
        y: box.y - margin.top,
        width: box.width + margin.left + margin.right,
        height: box.height + margin.top + margin.bottom,
      })
      const list = { width: Math.min(TAG_LIST_SIZE.width, area.width), height: Math.min(TAG_LIST_SIZE.height, area.height) }
      const at = placeBeside({ anchor, avoid: bar, size: list, area, gap: TAG_LIST_GAP, prefer: 'below' })
      const isAbove = at.y + list.height <= anchor.y
      return isAbove
        ? { left: at.x, bottom: size.height - at.y - list.height, width: list.width, maxHeight: at.y + list.height - area.y }
        : { left: at.x, top: at.y, width: list.width, maxHeight: bottom - at.y }
    }
    const live = currentLive(state)
    const item = box ? live.nodes[selectedId!] : relationsOf(live)[selectedShape!.relation.id]
    const height = BESIDE_SIZE.height + (box ? 0 : BESIDE_EXTRA.relation) + (item?.note ? BESIDE_EXTRA.note : 0)
    const panel = { width: Math.min(BESIDE_SIZE.width, area.width), height: Math.min(height, area.height) }
    const others = Object.values(boxes).map(toScreen)
    const at =
      !box && barAt
        ? placeBeside({ anchor: barAt, avoid: editPanels, others, size: panel, area, gap: BAR_PANEL_GAP, prefer: 'below' })
        : placeBeside({
            anchor: toScreen(target),
            avoid: [...avoidBoxes.map(toScreen), ...bar],
            others,
            size: panel,
            area,
            gap: BESIDE_GAP,
            prefer: box?.side === 'left' ? 'left' : 'right',
          })
    return { left: at.x, top: at.y, width: panel.width, maxHeight: bottom - at.y }
  }
  const besideAt = besideStyle()
  const bar = toolbarEditing ? (
    <ToolbarEditor actions={actions} position={`${barAt?.x}:${barAt?.y}:${barAt?.width}:${barAt?.height}:${size.width}x${size.height}`} onDragChange={setToolbarDragging} />
  ) : selectedBox ? (
    <NodeActionBar actions={actions} />
  ) : (
    <RelationActionBar actions={actions} />
  )
  const [measureZoom, zoomSize] = useElementSize()
  /** 電腦下方的位置：在畫布中間，不蓋住左下角的縮放按鈕；放不下時縮成按鈕，使用中則蓋住縮放按鈕 */
  const slotPlace = (): { compact: boolean; iconOnly?: boolean; style?: CSSProperties } => {
    if (isMobile()) return { compact: false }
    const start = BOX_MARGIN + (zoomSize?.width ?? 0) + BOX_GAP
    const room = size.width - BOX_MARGIN - start
    const want = search.open && !picking ? BOX_OPEN_WIDTH : BOX_WIDTH
    if (room >= BOX_MIN_WIDTH) {
      const width = Math.min(want, room)
      return { compact: false, style: { width, left: Math.min(Math.max(start, (size.width - width) / 2), size.width - BOX_MARGIN - width) } }
    }
    if (search.open || picking) return { compact: true, style: { left: BOX_MARGIN, width: Math.min(want, size.width - BOX_MARGIN * 2) } }
    return { compact: true, iconOnly: start + BOX_BUTTON_WIDTH > size.width - BOX_MARGIN, style: { left: start } }
  }
  const slot = slotPlace()
  /** 手機底部依序為點選提示、面板、動作列、輸入框，一次只顯示一種 */
  const boxShown = !picking && (!isMobile() || (search.open && !toolbarEditing) || (!panelOpen && !barShown && !session))
  /** 手機：中心主題或選取的項目完全移出畫面時，底部右上方的置中按鈕 */
  const rootBox = boxes[canvas.rootId]
  const mobileCenter = isMobile() && size.width > 0 && !pinching && !panelOpen && !(searching && search.expanded) && !dragging
  const rootAway = mobileCenter && rootBox !== undefined && offScreen(rootBox)
  const selectedAway = mobileCenter && selectedCenter !== undefined && offScreen(selectedCenter)
  /** 浮在手機底部那一列上方 */
  const aboveSlot = `mind-controls absolute z-6 hidden cursor-default items-center rounded-xl border border-line bg-white p-1 shadow-panel mobile:flex ${
    barShown && !panelOpen && !session ? 'bottom-[calc(--spacing(23.5)+env(safe-area-inset-bottom))]' : 'bottom-[calc(--spacing(20.5)+env(safe-area-inset-bottom))]'
  }`
  const relationOverlay = (
    <>
      {shapes.map(({ relation, curve }) => {
        if ((!relation.label && !relation.note) || relation.id === labelEditId) return null
        const at = pointAt(curve, relation.labelPosition ?? 0.5)
        const noteShown = relation.note !== undefined && isNoteShown(relation)
        const noteStyle = noteShown ? resolveNoteStyle(relation, noteTypes) : undefined
        return (
          // 標籤文字的中心在線上；展開的備註畫在標籤框裡、文字下方，寬度撐滿標籤內部
          <div
            key={relation.id}
            data-relation-id={relation.id}
            className={`mind-relation-label absolute flex -translate-x-1/2 cursor-pointer flex-col rounded-sm bg-surface px-1 text-13 leading-5 ${
              relation.id === selectedRelationId ? 'text-accent-strong' : 'text-muted'
            }${dimmed(relation.id) ? ' opacity-30' : ''}`}
            style={{ left: at.x, top: at.y - RELATION_LABEL_HEIGHT / 2 }}
            onDoubleClick={(e) => {
              if (!store.getState().connecting) startLabelEditing(relation.id, labelCaretAt(relation.id, e))
            }}
          >
            {(relation.label || !noteShown) && (
              <div className="mind-label-text text-center whitespace-pre">
                {relation.label}
                {relation.note && !noteShown && (
                  <NoteIcon
                    className="ml-0.5 border-none bg-transparent align-middle"
                    onOpen={() => editNote({ kind: 'relation', id: relation.id })}
                  />
                )}
              </div>
            )}
            {noteStyle && (
              <div
                className={`mind-note-box cursor-pointer ${relation.label ? 'mt-1 ' : ''}${noteBoxClass(noteStyle)}`}
                style={noteBoxStyle(noteStyle)}
                onClick={(e) => openNoteBox(e, { kind: 'relation', id: relation.id })}
              >
                <NodeContent content={relation.note!} loadImage={loadImage} />
              </div>
            )}
          </div>
        )
      })}
      {selectedShape && labelEditId === null && !search.open && (
        <svg {...layerProps}>
          {(['source', 'target'] as const).map((end) => {
            const { curve, relation } = selectedShape
            const anchor = end === 'source' ? curve.start : curve.end
            const handle = end === 'source' ? curve.c1 : curve.c2
            return (
              <g key={end}>
                <line className="stroke-accent stroke-1 opacity-50" x1={anchor.x} y1={anchor.y} x2={handle.x} y2={handle.y} />
                <circle className="fill-white stroke-accent stroke-2" cx={handle.x} cy={handle.y} r={HANDLE_RADIUS} />
                <circle
                  className="mind-relation-handle cursor-move fill-transparent [pointer-events:all]"
                  data-relation-id={relation.id}
                  data-end={end}
                  aria-label={end === 'source' ? '起點彎度把手' : '終點彎度把手'}
                  cx={handle.x}
                  cy={handle.y}
                  r={HANDLE_HIT_RADIUS}
                />
              </g>
            )
          })}
        </svg>
      )}
      {labelEditId &&
        !isMobile() &&
        (() => {
          const shape = shapes.find((item) => item.relation.id === labelEditId)
          if (!shape) return null
          const at = pointAt(shape.curve, shape.relation.labelPosition ?? 0.5)
          return editBeside ? (
            <RelationLabelPreview
              key={labelSession}
              ref={measureLabel}
              relation={shape.relation}
              noteStyle={resolveNoteStyle(shape.relation, noteTypes)}
              caret={labelCaret}
              onCaret={setLabelCaret}
              at={at}
              offset={LABEL_PREVIEW_OFFSET}
              loadImage={loadImage}
            />
          ) : (
            <RelationLabelEditor
              key={labelSession}
              label={shape.relation.label}
              caret={labelCaret}
              at={at}
              onFinish={commitEditing}
            />
          )
        })()}
    </>
  )

  return (
    <div
      ref={containerRef}
      className={`relative h-full w-full touch-none bg-surface text-ink select-none [-webkit-touch-callout:none] ${
        dragging ? 'cursor-grabbing [&_.mind-node]:cursor-grabbing' : panning ? 'cursor-grabbing' : 'cursor-grab'
      }${connecting ? ' [&_.mind-node]:cursor-crosshair' : ''}`}
      style={{ fontFamily: FONT_FAMILY }}
      onMouseDownCapture={keepEditingFocus}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerEnd}
      onPointerCancel={onPointerEnd}
      onContextMenu={(e) => e.preventDefault()}
    >
      {/* 面板旁邊與上方的空白也能拖曳、縮放畫布；超出的部分由外層裁切 */}
      <div className="absolute -inset-1000" />
      <div
        className="absolute top-0 left-0 origin-top-left"
        style={{ transform: `translate(${viewport.x}px, ${viewport.y}px) scale(${viewport.scale})` }}
      >
        <svg className={`pointer-events-none absolute top-0 left-0 h-px w-px overflow-visible ${searching ? 'opacity-30' : ''}`}>
          {Object.entries(boxes).map(([id, box]) => {
            const parentId = canvas.nodes[id].parentId
            return parentId ? <path key={id} className="fill-none stroke-faint stroke-2" d={edgePath(boxes[parentId], box)} /> : null
          })}
          {drop?.target && (
            <path className="fill-none stroke-accent stroke-2 [stroke-dasharray:6_4]" d={edgePath(boxes[drop.target.parentId], drop.target.slot)} />
          )}
        </svg>
        {relationLayer}
        {Object.entries(boxes).map(([id, box]) => {
          const node = canvas.nodes[id]
          const { margin } = frameOf(node)
          const collapsible = box.side !== 'root' && node.children.length > 0
          const preview = id === editingId ? editPreview : undefined
          const shown = id === editingId && !preview ? undefined : shownNote(node)
          const noteRect = shown ? frameOf(node).note : undefined
          return [
            <div
              key={id}
              data-id={id}
              className={`${nodeClass(id)}${nodeState(id)}${preview ? ` ${PICKED_IMAGE_CLASS}` : ''}`}
              style={nodeStyle(id, box.x, box.y)}
              onClick={(e) => onNodeClick(e, id)}
              onDoubleClick={(e) => {
                const afterConnect = e.timeStamp - connectClickRef.current < DOUBLE_CLICK_GUARD_MS
                const { connecting: linking, moving: choosing, widthPicks: picking } = store.getState()
                if (!linking && !choosing && !picking && !afterConnect) startEditingAt(id, e)
              }}
              onPointerUp={(e) => onNodePointerUp(e, id)}
            >
              {(id !== editingId || preview) && renderContent(preview?.content ?? node.content, preview !== undefined)}
              <TagChips node={node} tags={tagsOfNode(node)} frame={frameOf(node)} input={id === tagInputId ? tagInput : undefined} />
            </div>,
            shown && noteRect && (
              <div
                key={`${id}-note-box`}
                data-note-of={id}
                className={`mind-note-box absolute cursor-pointer ${noteBoxClass(shown.style)}${preview ? ` ${PICKED_IMAGE_CLASS}` : ''}`}
                style={{ ...noteBoxStyle(shown.style), left: box.x + noteRect.x, top: box.y + noteRect.y, width: noteRect.width, height: noteRect.height }}
                onClick={(e) => openNoteBox(e, { kind: 'node', id })}
              >
                {renderContent(shown.content, preview !== undefined)}
              </div>
            ),
            node.note && !isNoteShown(node) && id !== editingId && (
              <NoteIcon
                key={`${id}-note`}
                className="absolute -translate-1/2 border border-line bg-white"
                style={{ left: box.x + box.width - 2, top: box.y + 2 }}
                onOpen={() => editNote({ kind: 'node', id })}
              />
            ),
            collapsible && (
              <button
                key={`${id}-toggle`}
                type="button"
                className={`mind-toggle absolute box-border h-5.5 min-w-5.5 -translate-y-1/2 cursor-pointer rounded-full border px-1 py-0 font-family-inherit text-12 leading-5 mobile:h-6 mobile:min-w-6 mobile:leading-5.5 ${
                  box.side === 'left' ? '-translate-x-full' : ''
                } ${node.collapsed ? 'border-accent bg-accent font-semibold text-white' : 'border-faint bg-white text-muted'}${dimmed(id) ? ' opacity-30' : ''}`}
                style={{
                  left: box.side === 'left' ? box.x - margin.left - TOGGLE_GAP : box.x + box.width + margin.right + TOGGLE_GAP,
                  top: box.y + box.height / 2,
                }}
                title={node.collapsed ? '展開' : '收合'}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  saveEditing()
                  store.setCollapsed(id, !node.collapsed)
                }}
              >
                {node.collapsed ? node.children.length : '−'}
              </button>
            ),
          ]
        })}
        {drop?.target && (
          <div
            className="pointer-events-none absolute box-border rounded-md border-2 border-dashed border-accent bg-accent-tint"
            style={{
              left: drop.target.slot.x,
              top: drop.target.slot.y,
              width: drop.target.slot.width,
              height: drop.target.slot.height,
            }}
          />
        )}
        {drop && boxes[drop.nodeId] && (() => {
          const box = boxes[drop.nodeId]
          const world = toWorld(drop.point)
          const x = drop.touch ? world.x - box.width / 2 : world.x - drop.grab.x
          const y = drop.touch ? world.y - box.height - GHOST_LIFT / viewport.scale : world.y - drop.grab.y
          return (
            <div className={`${nodeClass(drop.nodeId)} pointer-events-none z-1 shadow-ghost`} style={nodeStyle(drop.nodeId, x, y)}>
              <NodeContent content={canvas.nodes[drop.nodeId].content} loadImage={loadImage} />
              <TagChips node={canvas.nodes[drop.nodeId]} tags={tagsOfNode(canvas.nodes[drop.nodeId])} frame={frameOf(canvas.nodes[drop.nodeId])} />
            </div>
          )
        })()}
        {relationOverlay}
        {editingId && boxes[editingId] && (
          <NodeEditor
            key={editKey}
            editKey={editKey!}
            onDraft={setEditDraft}
            hidden={editPreview !== undefined}
            node={canvas.nodes[editingId]}
            box={boxes[editingId]}
            store={store}
            loadImage={loadImage}
            saveImage={saveImage}
            caretPos={editPos?.id === editingId ? editPos.pos : null}
            contentRect={frameOf(canvas.nodes[editingId]).content}
            startEditingAtEnd={startEditingAtEnd}
          />
        )}
      </div>
      <div
        ref={measureZoom}
        className="mind-controls absolute bottom-4 left-4 flex cursor-default items-center gap-0.5 rounded-xl border border-line bg-white p-1 shadow-panel mobile:hidden"
        onMouseDown={(e) => e.preventDefault()}
        data-bar
      >
        <ActionButton icon="zoomOut" label="縮小" title={withKey('縮小', keys, 'zoomOut')} layout="icon" disabled={viewport.scale <= MIN_SCALE} onClick={() => zoomStep(1 / ZOOM_STEP)} />
        <span className="w-10 text-center text-14">{percent}%</span>
        <ActionButton icon="plus" label="放大" title={withKey('放大', keys, 'zoomIn')} layout="icon" disabled={viewport.scale >= MAX_SCALE} onClick={() => zoomStep(ZOOM_STEP)} />
        <span className="mx-1 h-5.5 w-px flex-none bg-line" />
        <ActionButton icon="centerView" label="畫面置中" title={withKey('畫面置中', keys, 'centerView')} layout={size.width < NARROW_CANVAS ? 'icon' : 'tab'} onClick={center} />
        <ActionButton icon="centerNode" label="節點置中" title={withKey('節點置中', keys, 'centerNode')} layout={size.width < NARROW_CANVAS ? 'icon' : 'tab'} disabled={!selectedCenter} onClick={centerSelected} />
        <EditLockMenu store={store} />
      </div>
      {(rootAway || selectedAway) && (
        <div className={`${aboveSlot} right-3 gap-0.5`} onMouseDown={(e) => e.preventDefault()}>
          {rootAway && <ActionButton icon="centerView" label="畫面置中" onClick={center} />}
          {rootAway && selectedAway && <span className="mx-1 h-5.5 w-px flex-none bg-line" />}
          {selectedAway && <ActionButton icon="centerNode" label="節點置中" onClick={centerSelected} />}
        </div>
      )}
      {pinching && <div className={`${aboveSlot} left-1/2 h-9 -translate-x-1/2 px-3.5 text-14`}>{percent}%</div>}
      {boxShown && (
        <SearchBox
          store={store}
          search={search}
          onSearchChange={onSearchChange}
          rows={rows}
          activeRow={activeRow?.id ?? null}
          count={hits.length}
          index={hitIndex}
          tags={sortedTags(currentFile(state)).map((tag) => ({ tag, style: typeOfTag(tagSource, tag).style }))}
          compact={slot.compact}
          iconOnly={slot.iconOnly}
          onVisit={visitHit}
          onStep={stepHit}
          onClose={closeSearch}
          link={linkControls()}
          listRef={listRef}
          className={BOTTOM_SLOT}
          style={slot.style}
        />
      )}
      {barShown && !isMobile() && (
        <div
          ref={measureBar}
          className={`mind-controls absolute w-max cursor-default ${toolbarEditing ? 'z-40' : 'z-7'}`}
          style={{ left: barAt?.x ?? 0, top: barAt?.y ?? 0, maxWidth: besideArea.width, visibility: barAt ? undefined : 'hidden' }}
        >
          {bar}
        </div>
      )}
      {barShown && isMobile() && !panelOpen && !session && (
        <div className={`${BOTTOM_SLOT} ${toolbarEditing ? 'z-40!' : ''}`}>{bar}</div>
      )}
      {picking && (
        <div className={BOTTOM_SLOT} style={slot.style}>
          {connecting && <PickPrompt text="點選要連到的節點" onCancel={store.cancelConnecting} />}
          {moving && <PickPrompt text="點選要搬到的節點" onCancel={store.cancelMoving} />}
          {widthPicks && (
            <PickPrompt
              text="點選要統一寬度的節點"
              onCancel={store.cancelUnifyWidth}
              finish={{ run: finishUnifyWidth, disabled: widthPicks.length === 0 }}
            />
          )}
        </div>
      )}
      {actions.imageInput}
      {besideAt && beside?.render(besideAt)}
      {preview && <ImagePreview assetId={preview} loadImage={loadImage} onClose={() => setPreview(null)} />}
    </div>
  )
}

/** 連結目前連到的畫布或節點 */
function describeTarget(canvases: readonly Canvas[], { canvasId, nodeId }: CanvasTarget): HitDescription {
  const canvas = canvases.find((item) => item.id === canvasId)
  if (!canvas) return { label: '連結的畫布已刪除', detail: '' }
  if (!nodeId) return { label: canvas.title, detail: '' }
  return canvas.nodes[nodeId] ? describeNode(canvas, nodeId) : { label: '連結的節點已刪除', detail: canvas.title }
}

/** 有備註的節點、關聯線上的圖示；點擊開啟備註面板 */
function NoteIcon({ className, style, onOpen }: { className: string; style?: CSSProperties; onOpen: () => void }) {
  return (
    <button
      type="button"
      aria-label="開啟備註"
      title="備註"
      className={`mind-note-icon inline-flex size-5 cursor-pointer items-center justify-center rounded-full p-0 text-muted hover:text-accent-strong mobile:size-7 ${className}`}
      style={style}
      onMouseDown={(e) => e.preventDefault()}
      onClick={(e) => {
        e.stopPropagation()
        onOpen()
      }}
    >
      <Icon name="note" size={12} />
    </button>
  )
}
