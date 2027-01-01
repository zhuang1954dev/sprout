import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { User } from 'firebase/auth'
import { MindMapCanvas } from './components/MindMapCanvas'
import type { BesideEdit, BesidePanel, SearchSources } from './components/MindMapCanvas'
import { commandAction } from './components/search/searchActions'
import type { SearchState } from './components/search/searchState'
import { CLOSED_SEARCH, searchInOtherCanvas, withClosed } from './components/search/searchState'
import { useNodeClipboard } from './components/nodeClipboard'
import { SignInScreen } from './components/SignInScreen'
import { FilesPage } from './components/files/FilesPage'
import { useFileImport } from './components/files/useFileImport'
import { useFilesView } from './components/files/useFilesView'
import { DocumentPanel } from './components/document/DocumentPanel'
import { useDocumentView } from './components/document/useDocumentView'
import { SettingsPage } from './components/settings/SettingsPage'
import { useOverlayKeys } from './components/page/overlays'
import { AnimationStoreContext } from './components/animationContext'
import { PaletteStoreContext } from './components/paletteContext'
import { NoteTypeStoreContext } from './components/noteTypeContext'
import { MainBars } from './components/main/MainBars'
import { ConfirmDialog } from './components/page/ConfirmDialog'
import { EditPanel } from './components/EditPanel'
import { commitEditing, focusEditing, focusNodeEditor, keepCaretInNode, saveEditing } from './components/editorBridge'
import type { SideView } from './components/SideSwitch'
import { MobileSideTabs, SideSwitch } from './components/SideSwitch'
import { isMobile } from './components/mobile'
import { BESIDE_PANEL_DEFAULT, besideAreaOf } from './core/besidePanel'
import { DockResizer } from './components/DockResizer'
import { dockLayout } from './components/dockLayout'
import { FloatingResizers } from './components/FloatingResizers'
import { useTitleDrag } from './components/useTitleDrag'
import { useViewSize } from './components/useViewSize'
import { FLOATING_DEFAULT, defaultFloatingRect, fitRect } from './core/floatingPanel'
import type { EditWay } from './core/editWay'
import { isBeside } from './core/editWay'
import type { StylePanelPosition } from './storage/stylePanelPosition'
import type { DockSide } from './components/dockLayout'
import { useEditPanelDock } from './components/useEditPanelDock'
import { useEditWay } from './components/useEditWay'
import { useSideWidth } from './components/useSideWidth'
import { NotePanel } from './components/NotePanel'
import { NOTE_PANEL } from './core/features'
import { mergeLabelNote, mergeNoteLines } from './core/noteLines'
import { relationsOf } from './core/relations'
import { StylePanel } from './components/style/StylePanel'
import { useStylePanel } from './components/style/useStylePanel'
import { NodeTagInput } from './components/tags/NodeTagInput'
import { TagPickerPanel } from './components/tags/TagPickerPanel'
import { ManageTagsPage } from './components/tags/manage/ManageTagsPage'
import { useTagPicker } from './components/tags/useTagPicker'
import type { Panel } from './components/actions/useItemActions'
import { useItemActions } from './components/actions/useItemActions'
import { ToolbarStoreContext } from './components/actions/toolbarContext'
import { useShortcutCommand } from './components/shortcutCommands'
import { ToastHost } from './components/ToastHost'
import { showToast } from './components/toast'
import { createEditorStore, currentCanvas, currentFile } from './store/editorStore'
import { createFileSession, newFile } from './store/fileSession'
import { createLastSessionRecorder } from './store/lastSessionRecorder'
import { createShortcutStore } from './store/shortcutStore'
import { ShortcutStoreContext } from './components/shortcutKeys'
import type { RestoreNotice } from './store/restoreSession'
import { RESTORE_NOTICE_TEXT, restoreLastSession } from './store/restoreSession'
import { NODE_LIMIT_TEXT } from './core/nodeLimit'
import type { ViewCenter } from './core/viewport'
import { useEditorState } from './store/useEditor'
import { createIndexedDbStorage, deleteIndexedDbStorage } from './storage/indexedDbStorage'
import { createGuestModeStorage } from './storage/guestMode'
import { firestore, signIn, signOutUser, switchAccount, watchUser } from './sync/firebase'
import {
  createFirestoreFolderRemote,
  createFirestoreNoteTypesRemote,
  createFirestoreAnimationRemote,
  createFirestorePaletteRemote,
  createFirestoreRemote,
  createFirestoreShortcutRemote,
  createFirestoreToolbarRemote,
} from './sync/firestoreRemote'
import { createFolderSync } from './sync/folderSync'
import { createFolderSession } from './store/folderSession'
import { connectSettingsSync } from './sync/settingsSync'
import { parseAnimation } from './core/animation'
import { parsePalette } from './core/palette'
import { parseNoteTypeSettings } from './core/noteTypes'
import { createNoteTypeStore } from './store/noteTypeStore'
import { createAnimationStore } from './store/animationStore'
import { createPaletteStore } from './store/paletteStore'
import { createToolbarStore } from './store/toolbarStore'
import { newTagColors } from './core/tags'
import { connectShortcutSync } from './sync/shortcutSync'
import { connectToolbarSync } from './sync/toolbarSync'
import { createSyncEngine } from './sync/syncEngine'
import { FONT_FAMILY } from './components/nodeAppearance'
import { useVisualViewport } from './components/useVisualViewport'

/** 沒有開啟畫布時的瀏覽器分頁標題 */
const APP_TITLE = 'Sprout'
/** 桌面的面板：浮在畫布上的卡片，和畫面邊緣留 16px、上方留給固定的按鈕（間距與 dockLayout 相同） */
const PANEL_CARD = 'box-border overflow-hidden rounded-xl border border-line bg-white shadow-panel'
/** 固定的編輯面板 */
const EDIT_DOCKED: Record<DockSide, string> = { right: 'mt-18.5', left: 'mt-18.5 mb-4', bottom: 'ml-4' }
/** 桌面浮動的編輯面板；調整大小的範圍在框線外，由裡面的面板裁切圓角 */
const EDIT_FLOATING = 'fixed z-15 box-border rounded-xl border border-line bg-white shadow-panel [&>aside]:overflow-hidden [&>aside]:rounded-xl mobile:border-0'

/** 在編輯的節點旁邊的編輯面板，位置由畫布設定 */
const EDIT_BESIDE =
  'absolute top-(--beside-y) left-(--beside-x) z-15 box-border h-(--beside-height) w-(--beside-width) rounded-xl border-2 border-accent bg-white shadow-panel [&>aside]:overflow-hidden [&>aside]:rounded-lg'

/** 桌面放大的編輯面板：蓋住畫布，上方固定的按鈕與右側的樣式面板保留 */
const EDIT_MAXIMIZED = `relative z-15 mt-18.5 mb-4 ml-4 [grid-area:canvas] ${PANEL_CARD}`

/** syncing：首次同步中，禁止操作；closed：沒有開啟中的檔案（顯示「所有檔案」）；ready：已開啟檔案 */
type Status = 'syncing' | 'closed' | 'ready' | 'error'

const guestMode = createGuestModeStorage()

/** 工作區：本機快照依帳號分開，登入時與雲端同步；uid 為 null 表示免登入，只存本機 */
function Workspace({ uid, account }: { uid: string | null; account: string }) {
  const [tooLarge, setTooLarge] = useState<string[]>([])
  const dbName = `sprout-${uid ?? 'guest'}`
  const [local] = useState(() => createIndexedDbStorage(indexedDB, dbName))
  const [palette] = useState(() => createPaletteStore(local))
  const [noteTypes] = useState(() => createNoteTypeStore(local))
  const [animation] = useState(() => createAnimationStore(local))
  const [toolbar] = useState(() => createToolbarStore(local))
  const [store] = useState(() =>
    createEditorStore(newFile(), {
      onNodeLimit: () => showToast(NODE_LIMIT_TEXT),
      tagColors: () => newTagColors(palette.getState()),
      noteTypes: () => noteTypes.getState(),
    }),
  )
  const [engine] = useState(() =>
    uid
      ? createSyncEngine(local, createFirestoreRemote(firestore, uid), {
          onTooLarge: setTooLarge,
        })
      : null,
  )
  const [folderSync] = useState(() => (uid ? createFolderSync(local, createFirestoreFolderRemote(firestore, uid)) : null))
  const [status, setStatus] = useState<Status>('syncing')
  const [session] = useState(() =>
    createFileSession(store, engine?.storage ?? local, {
      onClose: (file, elsewhere) => {
        setStatus('closed')
        if (elsewhere) showToast(`「${file.title}」已在其他裝置刪除`)
      },
      onLeave: commitEditing,
    }),
  )
  const [folders] = useState(() => createFolderSession(folderSync?.storage ?? local, session))
  const [recorder] = useState(() => createLastSessionRecorder(store, local))
  const [shortcuts] = useState(() => createShortcutStore(local))
  /** 還原的畫面位置，只用於還原時的畫布 */
  const [restored, setRestored] = useState<{ key: string; view: ViewCenter } | null>(null)
  const noticeRef = useRef<RestoreNotice | null>(null)
  const [cover, setCover] = useState(0)
  /** 從畫布開啟的「所有檔案」；沒有開啟中的檔案時一律顯示 */
  const [filesOpen, setFilesOpen] = useState(false)
  /** 開啟「所有檔案」時直接修改名稱的檔案 */
  const [renamingFile, setRenamingFile] = useState<string | null>(null)
  const [settingsOpen, setSettingsOpen] = useState(false)
  /** 「整理標籤」整頁；沒有開啟中的檔案時關閉 */
  const [manageOpen, setManageOpen] = useState(false)
  if (manageOpen && status === 'closed') setManageOpen(false)
  const [panel, setPanelState] = useState<Panel | null>(null)
  const [noteOpen, setNoteOpenState] = useState(false)
  /** 手機一次只顯示一個面板：開啟備註時關閉其他面板，反之亦然 */
  const setPanel = useCallback((next: Panel | null) => {
    if (next !== null && isMobile()) setNoteOpenState(false)
    setPanelState(next)
  }, [])
  const setNoteOpen = useCallback((open: boolean) => {
    if (open && isMobile()) setPanelState(null)
    setNoteOpenState(open)
  }, [])
  const closePanel = useCallback(() => setPanelState(null), [])
  const closeNote = useCallback(() => setNoteOpenState(false), [])
  const closeSettings = useCallback(() => setSettingsOpen(false), [])
  const openSettings = () => {
    saveEditing()
    setSettingsOpen(true)
  }
  useOverlayKeys(shortcuts)
  useShortcutCommand('openSettings', openSettings)
  const openManageTags = () => {
    if (status !== 'ready') return false
    saveEditing()
    store.commitDocument()
    setManageOpen(true)
  }
  useShortcutCommand('manageTags', openManageTags)

  const filesView = useFilesView()
  const [importedFolder, setImportedFolder] = useState('')
  const filesShown = filesOpen || status === 'closed'
  const openFiles = () => {
    saveEditing()
    store.commitDocument()
    setFilesOpen(true)
  }
  const closeFiles = () => {
    setFilesOpen(false)
    setRenamingFile(null)
    filesView.leave()
  }
  /** 開啟或新增檔案後進入畫布 */
  const showCanvas = () => {
    closeFiles()
    setStatus('ready')
  }
  const openInCanvas = async (action: () => Promise<void>) => {
    try {
      await action()
      if (session.openFileId()) showCanvas()
    } catch {
      showToast('開啟失敗，請再試一次。')
    }
  }
  const createFile = () =>
    openInCanvas(async () => {
      commitEditing()
      await session.create()
    })
  const openFile = (id: string) =>
    openInCanvas(async () => {
      if (session.openFileId() !== id) commitEditing()
      await session.open(id)
      // 檔案可能剛在其他裝置刪除
      if (session.openFileId() !== id) throw new Error('檔案不存在')
    })
  const fileImport = useFileImport({
    session,
    folders,
    noteTypes,
    onFile: showCanvas,
    onFolder: (folder) => {
      filesView.showFolder(folder.id)
      setImportedFolder(folder.id)
      setFilesOpen(true)
    },
  })
  useShortcutCommand('allFiles', openFiles)
  useShortcutCommand('newFile', () => void createFile())
  useShortcutCommand('importFile', fileImport.pick)
  useShortcutCommand('fileFilter', () => {
    openFiles()
    filesView.setFilterOpen(true)
  })
  // 從畫布開啟時一律為開啟；已經在「所有檔案」時切換
  useShortcutCommand('currentFolderOnly', () => {
    if (status === 'closed') return false
    openFiles()
    filesView.setCurrentOnly(filesShown ? !filesView.currentOnly : true)
  })
  const editorState = useEditorState(store)
  const { id: fileId, folderId } = currentFile(editorState)
  /** 手機的畫布沒有顯示檔名，改在「所有檔案」修改 */
  const renameInFiles = () => {
    if (folderId) filesView.showFolder(folderId)
    setRenamingFile(fileId)
    openFiles()
  }
  const { id: canvasId, layout, title: canvasTitle, nodes } = currentCanvas(editorState)
  const editingNode = editorState.editingId ? nodes[editorState.editingId] : undefined
  const editTarget = editorState.session?.target
  const editingRelation = editTarget?.kind === 'relation' ? relationsOf(currentCanvas(editorState))[editTarget.id] : undefined
  const [sideWidth, setSideWidth] = useSideWidth()
  const [dock, setDock] = useEditPanelDock()
  const canvasArea = useRef<HTMLElement>(null)
  const dockArea = useRef<HTMLDivElement>(null)
  const [sideView, setSideViewState] = useState<SideView>('edit')
  const [viewFor, setViewFor] = useState<string | null>(null)
  // 開始編輯時：備註開著為並列（手機不並列），否則只有編輯面板
  if (editorState.editingId !== viewFor) {
    setViewFor(editorState.editingId)
    if (editorState.editingId) setSideViewState(noteOpen && !isMobile() ? 'both' : 'edit')
  }
  const setSideView = (view: SideView) => {
    if (view === 'note' && !isMobile()) focusNodeEditor(document.querySelector('[data-panel="edit"]'))
    if (view !== 'edit') setNoteOpen(true)
    setSideViewState(view)
  }
  const closeSide = () => {
    commitEditing()
    closeNote()
  }
  const itemActions = useItemActions({ store, session, shortcuts, panel, onPanelChange: setPanel })
  /** 點選節點中（關聯線、搬到…、統一寬度） */
  const picking = editorState.connecting || editorState.moving || editorState.widthPicks !== null
  const mobileTabs = NOTE_PANEL ? <MobileSideTabs view={sideView} onChange={setSideView} /> : undefined
  const showEdit = editingNode !== undefined && sideView !== 'note'
  const showNote = NOTE_PANEL && noteOpen && (editingNode === undefined || sideView !== 'edit')
  const styleView = useStylePanel()
  /** 手機點選節點時暫時不顯示，露出畫布與提示 */
  const styleOpen = panel === 'style' && !(picking && isMobile())
  /** 電腦固定在右側，手機從底部展開 */
  const styleVariant = isMobile() ? 'sheet' : styleView.position === 'right' ? 'docked' : 'beside'
  // 開始編輯或換成編輯其他項目時結束貼標籤；編輯中再開啟時兩個面板同時顯示
  const editSession = editorState.session?.id ?? null
  const [seenSession, setSeenSession] = useState(editSession)
  const editStarted = editSession !== null && editSession !== seenSession
  if (editSession !== seenSession) setSeenSession(editSession)
  /** 貼標籤的節點；選取其他節點時跟著換，沒有選取節點時結束 */
  const taggedNode = panel === 'tag' && !editStarted && editorState.selectedId ? nodes[editorState.selectedId] : undefined
  if (panel === 'tag' && !taggedNode) setPanelState(null)
  const tagPicker = useTagPicker(store, taggedNode, () => newTagColors(palette.getState()))
  const tagOnNode = taggedNode !== undefined && !isMobile()
  const sideOpen = showNote || (styleOpen && styleVariant !== 'beside') || (taggedNode !== undefined && !tagOnNode)
  const editing = editingNode !== undefined || editingRelation !== undefined
  const [documentView, setDocumentView] = useDocumentView()
  /** 整張 Markdown；換成編輯單一節點或線後就算關閉 */
  const showDocument = documentView.open && !editing
  /** 編輯節點與整張 Markdown 分開記住編輯方式；大小共用 */
  const [itemWay, setItemWay] = useEditWay('item', editSession)
  const [documentWay, setDocumentWay] = useEditWay('document', showDocument ? `${fileId}:${canvasId}` : null)
  const [way, setWay] = showDocument ? [documentWay, setDocumentWay] : [itemWay, setItemWay]
  const view = useViewSize()
  const {
    drag,
    handlers: titleDrag,
    cancel: cancelDrag,
  } = useTitleDrag({
    area: dockArea,
    view,
    size: dock.floating ?? FLOATING_DEFAULT,
    onDock: (position) => setWay({ position }),
    onFloat: (floating) => {
      setWay({ position: 'floating' })
      setDock({ floating })
    },
  })
  const [maximized, setMaximizedState] = useState(documentView.maximized)
  const setMaximized = (next: boolean) => {
    setMaximizedState(next)
    if (documentView.open) setDocumentView({ open: true, maximized: next })
  }
  useEffect(() => {
    if (editing && documentView.open) setDocumentView({ open: false, maximized: false })
  })
  const setDocumentOpen = (open: boolean) => {
    store.commitDocument()
    commitEditing()
    setMaximizedState(false)
    setDocumentView({ open, maximized: false })
  }
  const toggleMarkdown = () => {
    if (status !== 'ready') return false
    setDocumentOpen(!showDocument)
  }
  useShortcutCommand('toggleMarkdown', toggleMarkdown)
  useShortcutCommand('editToggleMarkdown', toggleMarkdown)
  /** 編輯面板開著：編輯節點、關聯線標籤或整張 Markdown */
  const panelShown = editing || showDocument
  if (drag && !panelShown) cancelDrag()
  /** 面板在編輯的節點或關聯線旁邊；整張 Markdown 沒有這種方式 */
  const besideSide = editing && isBeside(way.position) ? way.position : null
  const [panelElement, setPanelElement] = useState<HTMLDivElement | null>(null)
  const editBeside: BesideEdit | undefined = besideSide ? { side: besideSide, size: dock[besideSide] ?? BESIDE_PANEL_DEFAULT[besideSide], panel: panelElement } : undefined
  const besideShown = besideSide !== null && !drag
  /** 固定的位置；在節點旁邊、浮動或拖曳中為 null */
  const editDock = maximized || drag || way.position === 'floating' || isBeside(way.position) ? null : way.position
  const floatingRect = editDock || maximized || besideShown ? null : (drag?.rect ?? fitRect(dock.floating ?? { x: 0, y: 0, ...FLOATING_DEFAULT }, view))
  // 第一次從選單選「浮動」時，依畫布目前的範圍放在右上角
  const placing = panelShown && !isMobile() && way.position === 'floating' && !dock.floating
  useLayoutEffect(() => {
    if (placing && canvasArea.current) setDock({ floating: defaultFloatingRect(canvasArea.current.getBoundingClientRect(), view) })
  })
  /** 節點旁邊的面板在畫布中的範圍，以及可以放大到的右緣與下緣 */
  const measureBeside = () => {
    const canvas = canvasArea.current!.getBoundingClientRect()
    const { x, y, width, height } = panelElement!.getBoundingClientRect()
    const area = besideAreaOf(canvas, 0)
    return { rect: { x: x - canvas.x, y: y - canvas.y, width, height }, view: { width: area.x + area.width, height: area.y + area.height } }
  }
  const dockSizes = { right: sideWidth, left: dock.leftWidth, bottom: dock.bottomHeight }
  /** 固定在右側、沒有和編輯面板分空間時四組全部列出 */
  const styleShowAll = styleVariant === 'docked' && !(panelShown && (editDock === 'right' || editDock === 'bottom'))
  const stylePanelProps = { store, view: styleView, onClose: closePanel, onCoverChange: setCover }
  const tagPanelProps = { store, picker: tagPicker, onManage: openManageTags, onClose: closePanel, onCoverChange: setCover }
  const placeStylePanel = (position: StylePanelPosition) => () => {
    if (isMobile()) return false
    styleView.setPosition(position)
    if (editorState.selectedId !== null || editorState.selectedRelationId !== null) setPanel('style')
  }
  useShortcutCommand('styleBeside', placeStylePanel('beside'))
  useShortcutCommand('styleRight', placeStylePanel('right'))
  const beside: BesidePanel | undefined = tagOnNode
    ? { kind: 'tags', render: (style) => <TagPickerPanel {...tagPanelProps} variant="beside" style={style} /> }
    : styleOpen && styleVariant === 'beside'
      ? { kind: 'style', render: (style) => <StylePanel {...stylePanelProps} variant="beside" style={style} /> }
      : undefined
  const viewKey = `${fileId}:${canvasId}:${layout}`
  const canvasKey = `${fileId}:${canvasId}`
  const [search, setSearch] = useState<SearchState>(CLOSED_SEARCH)
  const [searchFor, setSearchFor] = useState({ fileId, canvasId })
  if (searchFor.fileId !== fileId || searchFor.canvasId !== canvasId) {
    setSearchFor({ fileId, canvasId })
    setSearch((prev) => searchInOtherCanvas(prev, searchFor.fileId === fileId))
  }
  // 「連結節點」只在原本的編輯中有作用
  if (search.link && (!panelShown || search.link.owner !== editSession)) setSearch(withClosed)
  const linking = search.link !== null
  // 樣式、標籤、搜尋與連線要看得到畫布，放大時使用就縮回
  if (maximized && (!panelShown || besideSide || beside || editorState.connecting || search.open)) setMaximized(false)
  const editPanelProps = {
    placement: {
      way,
      canBeside: !showDocument,
      // 選了位置（含選卡片）就縮回；只換顯示的內容時維持放大
      onWayChange: (patch: Partial<EditWay>) => {
        if (patch.position) setMaximized(false)
        setWay(patch)
      },
      maximized,
      onToggleMaximized: () => {
        if (!maximized) {
          if (beside) closePanel()
          setSearch(withClosed)
        }
        setMaximized(!maximized)
      },
      titleDrag: maximized ? undefined : titleDrag,
    },
    onToggleStyle: () => setPanel(styleOpen ? null : 'style'),
    linking,
  }
  /** 在設定頁選擇編輯節點的方式；編輯中選「只有結果」時，游標留在節點的相同位置，離開設定後繼續輸入 */
  const chooseWay = (patch: Partial<EditWay>) => {
    if (patch.mode === 'render') keepCaretInNode()
    if (editing) setMaximized(false)
    setItemWay(patch)
  }
  if (restored && restored.key !== viewKey) setRestored(null)
  const imageIo = useMemo(() => ({ load: session.loadImage, save: session.saveImage }), [session])
  const pageOpen = settingsOpen || filesShown || manageOpen
  useNodeClipboard(store, imageIo, !pageOpen)
  // 編輯中開啟整頁或貼標籤，關閉後回到編輯區繼續輸入
  const tagging = panel === 'tag'
  useEffect(() => {
    if (!pageOpen && !tagging && store.getState().session && document.activeElement === document.body) focusEditing()
  }, [pageOpen, tagging, store])

  /** 先確認可以使用本機儲存，再開始同步（免登入時不同步）；首次同步結束（完成、離線、失敗或逾時）後還原上次操作紀錄，沒有時選擇檔案 */
  useEffect(() => {
    let active = true
    let stop: (() => void) | undefined
    session.list().then(
      () => {
        if (!active) return
        stop = engine?.connect(session)
        void (engine ? engine.firstSync() : Promise.resolve())
          .then(() => restoreLastSession(store, session, local))
          .catch(() => null)
          .then((result) => {
            if (!active) return
            if (!result) {
              setStatus('closed')
              return
            }
            const state = store.getState()
            const canvas = currentCanvas(state)
            setRestored({ key: `${currentFile(state).id}:${canvas.id}:${canvas.layout}`, view: result.view })
            noticeRef.current = result.notice ?? null
            setStatus('ready')
          })
      },
      () => active && setStatus('error'),
    )
    return () => {
      active = false
      stop?.()
    }
  }, [engine, session, store, local])

  useEffect(() => folderSync?.connect(), [folderSync])

  useEffect(() => {
    void shortcuts.load().catch(() => undefined)
    if (!uid) return
    return connectShortcutSync(shortcuts, createFirestoreShortcutRemote(firestore, uid))
  }, [shortcuts, uid])

  useEffect(() => {
    void palette.load().catch(() => undefined)
    if (!uid) return
    return connectSettingsSync(palette, createFirestorePaletteRemote(firestore, uid), parsePalette)
  }, [palette, uid])

  useEffect(() => {
    const apply = () => {
      const { enabled, delayMs, durationMs } = animation.getState()
      const root = document.documentElement.style
      root.setProperty('--motion-duration', enabled ? `${durationMs}ms` : '0ms')
      root.setProperty('--motion-delay', enabled ? `${delayMs}ms` : '0ms')
    }
    apply()
    return animation.subscribe(apply)
  }, [animation])

  useEffect(() => {
    void animation.load().catch(() => undefined)
    if (!uid) return
    return connectSettingsSync(animation, createFirestoreAnimationRemote(firestore, uid), parseAnimation)
  }, [animation, uid])

  useEffect(() => {
    void noteTypes.load().catch(() => undefined)
    if (!uid) return
    return connectSettingsSync(noteTypes, createFirestoreNoteTypesRemote(firestore, uid), parseNoteTypeSettings)
  }, [noteTypes, uid])

  useEffect(() => {
    void toolbar.load().catch(() => undefined)
    if (!uid) return
    return connectToolbarSync(toolbar, createFirestoreToolbarRemote(firestore, uid))
  }, [toolbar, uid])

  useEffect(() => {
    const notice = noticeRef.current
    if (status !== 'ready' || !notice) return
    noticeRef.current = null
    showToast(RESTORE_NOTICE_TEXT[notice])
  }, [status])

  /** 瀏覽器分頁標題顯示目前畫布的名稱；登出或切換帳號時還原 */
  useEffect(() => {
    if (status !== 'ready') return
    document.title = canvasTitle
    return () => {
      document.title = APP_TITLE
    }
  }, [status, canvasTitle])

  useEffect(() => {
    if (status === 'ready') return recorder.start()
  }, [status, recorder])

  useEffect(() => {
    const flush = () => {
      saveEditing()
      void session.flush()
      void recorder.flush()
    }
    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') flush()
    }
    document.addEventListener('visibilitychange', onVisibilityChange)
    window.addEventListener('pagehide', flush)
    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange)
      window.removeEventListener('pagehide', flush)
    }
  }, [session, recorder])

  const flushAll = () => {
    saveEditing()
    store.commitDocument()
    return flushStores()
  }
  const flushStores = () => Promise.all([session.flush(), recorder.flush()])
  /** 有未上傳的修改時，先確認才登出 */
  const [confirmingSignOut, setConfirmingSignOut] = useState(false)
  /** 登出：等上傳（最多 5 秒），有未上傳的修改先詢問；登出後刪除這台裝置上該帳號的本機快照 */
  const signOutAndClear = async () => {
    await flushAll()
    const idle = Promise.all([engine?.idle(), folderSync?.idle()])
    if (engine) await Promise.race([idle, new Promise((resolve) => setTimeout(resolve, 5000))])
    const unsynced =
      (await local.listSyncRecords()).some((record) => record.pending) ||
      (await local.listPendingAssets()).length > 0 ||
      (await local.listFolderSyncRecords()).some((record) => record.pending)
    if (unsynced) setConfirmingSignOut(true)
    else await clearAndSignOut()
  }
  const clearAndSignOut = async () => {
    await signOutUser()
    await deleteIndexedDbStorage(indexedDB, dbName)
  }
  const reportSignOut = (action: Promise<void>) => void action.catch(() => showToast('登出失敗，請再試一次。'))
  /** 切換帳號：本機快照保留，未上傳的修改切回後再上傳；在點擊當下開啟登入視窗，同時寫入本機 */
  const switchAndKeep = () =>
    void Promise.all([switchAccount(), flushAll()]).catch(() => showToast('切換帳號失敗，請再試一次。'))
  useShortcutCommand('switchAccount', () => {
    if (!uid) return false
    switchAndKeep()
  })
  /** 免登入改用 Google 登入：在點擊當下開啟登入視窗（避免被瀏覽器擋下），同時寫入本機 */
  const accountActions = uid
    ? [
        { label: '切換帳號', run: switchAndKeep },
        { label: '登出', run: () => reportSignOut(signOutAndClear()) },
      ]
    : [
        {
          label: '使用 Google 登入',
          run: () =>
            void Promise.all([signIn(), flushAll()]).catch(() => showToast('登入失敗，請再試一次。')),
        },
      ]

  const searchSources: SearchSources = {
    actions: [
      commandAction('newCanvas', 'canvas'),
      commandAction('newFile', 'plus'),
      commandAction('importFile', 'importFile'),
      commandAction('allFiles', 'folder'),
      commandAction('fileFilter', 'filter'),
      commandAction('currentFolderOnly', 'folderScope'),
      commandAction('openFileList', 'chevronDown'),
      commandAction('renameFile', 'rename'),
      commandAction('renameCanvas', 'rename'),
      commandAction('manageTags', 'tag'),
      commandAction('toggleMarkdown', 'markdown'),
      { id: 'settings', icon: 'gear', label: '設定', run: openSettings },
      ...accountActions.map(({ label, run }) => ({ id: label, label, run })),
    ],
    listFiles: session.list,
    onOpenFile: (id) => void openFile(id),
  }

  /** 帳號選單：設定，以及切換帳號、登出或使用 Google 登入 */
  const accountMenu = [{ label: '設定', run: openSettings }, ...accountActions]

  return status === 'ready' || status === 'closed' ? (
    <ShortcutStoreContext value={shortcuts}>
      <AnimationStoreContext value={animation}>
      <PaletteStoreContext value={palette}>
      <NoteTypeStoreContext value={noteTypes}>
      <ToolbarStoreContext value={toolbar}>
        {status === 'ready' && (
        <div className="contents" inert={pageOpen}>
        <div className="relative flex min-w-0 flex-1 bg-surface">
          <div
            ref={dockArea}
            className="relative grid min-h-0 min-w-0 flex-1 overflow-clip mobile:flex"
            style={dockLayout({
              edit: panelShown ? editDock : null,
              side: sideOpen,
              sizes: dockSizes,
            })}
          >
            <main ref={canvasArea} className="min-h-0 min-w-0 flex-1 [grid-area:canvas]">
              <MindMapCanvas
                key={canvasKey}
                store={store}
                loadImage={session.loadImage}
                saveImage={session.saveImage}
                bottomInset={cover}
                onViewChange={recorder.setView}
                initialView={restored?.view}
                actions={itemActions}
                panelOpen={panel !== null}
                search={search}
                searchSources={searchSources}
                onSearchChange={setSearch}
                beside={beside}
                editBeside={editBeside}
                editCover={panelShown && !isMobile() && !placing ? (floatingRect ?? undefined) : undefined}
                tagInput={tagOnNode ? <NodeTagInput picker={tagPicker} /> : undefined}
              />
            </main>
            {panelShown && (
              <div
                ref={setPanelElement}
                className={`flex min-h-0 min-w-0 flex-col ${linking ? 'mobile:hidden' : 'mobile:contents'} ${
                  maximized
                    ? `${EDIT_MAXIMIZED} ${sideOpen ? 'mr-3' : 'mr-4'}`
                    : editDock
                      ? `relative [grid-area:edit] ${PANEL_CARD} ${EDIT_DOCKED[editDock]} ${editDock === 'bottom' && !sideOpen ? 'mr-4' : ''} ${editDock === 'right' && !sideOpen ? 'mb-4' : ''}`
                      : besideShown
                        ? EDIT_BESIDE
                        : EDIT_FLOATING
                }`}
                style={floatingRect ? { left: floatingRect.x, top: floatingRect.y, width: floatingRect.width, height: floatingRect.height } : undefined}
              >
                {editingNode && NOTE_PANEL && <SideSwitch view={sideView} onChange={setSideView} onClose={closeSide} />}
                {showDocument && (
                  <DocumentPanel key={canvasKey} store={store} session={session} placement={editPanelProps.placement} linking={linking} onClose={() => setDocumentOpen(false)} />
                )}
                {editingRelation && (
                  <EditPanel
                    key={`relation:${editingRelation.id}`}
                    store={store}
                    session={session}
                    content={mergeLabelNote(editingRelation.label, editingRelation.note)}
                    relationId={editingRelation.id}
                    {...editPanelProps}
                  />
                )}
                {showEdit && (
                  <EditPanel
                    key={editingNode.id}
                    store={store}
                    session={session}
                    content={mergeNoteLines(editingNode.content, editingNode.note)}
                    tabs={editingNode && mobileTabs}
                    {...editPanelProps}
                  />
                )}
                {floatingRect && <FloatingResizers measure={() => ({ rect: floatingRect, view })} onChange={(floating) => setDock({ floating })} />}
                {besideShown && <FloatingResizers beside measure={measureBeside} onChange={({ width, height }) => setDock({ [besideSide]: { width, height } })} />}
              </div>
            )}
            {sideOpen && (
              <div
                className={`relative flex min-h-0 min-w-0 flex-col [grid-area:side] mobile:contents ${PANEL_CARD} ${
                  panelShown && editDock === 'right' ? 'mt-3 mb-4' : `mt-18.5 ${panelShown && editDock === 'bottom' ? 'mb-3' : 'mb-4'}`
                }`}
              >
                {showNote && (
                  <NotePanel
                    store={store}
                    session={session}
                    mode={itemWay.mode}
                    onModeChange={(mode) => setItemWay({ mode })}
                    onClose={editingNode ? closeSide : closeNote}
                    closable={!editingNode}
                    tabs={editingNode && mobileTabs}
                  />
                )}
                {styleOpen && styleVariant !== 'beside' && <StylePanel {...stylePanelProps} variant={styleVariant} showAll={styleShowAll} />}
                {taggedNode && !tagOnNode && <TagPickerPanel {...tagPanelProps} variant="sheet" />}
              </div>
            )}
            {drag?.edge && (
              <div className="pointer-events-none absolute inset-0 z-14 grid mobile:hidden" style={dockLayout({ edit: drag.edge, side: sideOpen, sizes: dockSizes })}>
                <div data-dock-preview={drag.edge} className={`rounded-xl border-2 border-accent bg-accent-tint [grid-area:edit] ${EDIT_DOCKED[drag.edge]} ${sideOpen ? '' : drag.edge === 'bottom' ? 'mr-4' : 'mb-4'}`} />
              </div>
            )}
            {(sideOpen || (panelShown && editDock === 'right')) && <DockResizer side="right" canvas={canvasArea} onChange={setSideWidth} />}
            {panelShown && editDock === 'left' && <DockResizer side="left" canvas={canvasArea} onChange={(leftWidth) => setDock({ leftWidth })} />}
            {panelShown && editDock === 'bottom' && <DockResizer side="bottom" canvas={canvasArea} onChange={(bottomHeight) => setDock({ bottomHeight })} />}
          </div>
          <MainBars
            store={store}
            session={session}
            folders={folders}
            menu={{
              account: uid ? account : null,
              accountActions,
              onCreateFile: () => void createFile(),
              onImport: fileImport.pick,
              onOpenAllFiles: openFiles,
              onOpenSettings: openSettings,
            }}
            onOpenFile={(id) => void openFile(id)}
            onRenameInFiles={renameInFiles}
            markdownOpen={showDocument}
            onToggleMarkdown={toggleMarkdown}
            tooLarge={tooLarge}
          />
          <ToastHost className="absolute inset-x-0 top-16 mobile:top-auto mobile:bottom-[calc(--spacing(21)+env(safe-area-inset-bottom))]" />
        </div>
        </div>
        )}
        {filesShown && (
          <div className="contents" inert={settingsOpen}>
            <FilesPage
              session={session}
              folders={folders}
              view={filesView}
              listKey={`${status}:${importedFolder}`}
              onBack={status === 'ready' ? closeFiles : undefined}
              onOpenFile={(id) => void openFile(id)}
              onCreateFile={() => void createFile()}
              onImport={fileImport.pick}
              accountMenu={accountMenu}
              initialRenaming={renamingFile}
            />
          </div>
        )}
        {manageOpen && <ManageTagsPage store={store} onBack={() => setManageOpen(false)} />}
        {fileImport.input}
        {settingsOpen && <SettingsPage editWay={itemWay} onEditWayChange={chooseWay} onBack={closeSettings} />}
        {confirmingSignOut && (
          <div className="relative z-50">
            <ConfirmDialog
              title="仍要登出？"
              message="有修改尚未同步到雲端，登出後會從這台裝置刪除。"
              actions={[
                {
                  label: '登出',
                  danger: true,
                  run: () => {
                    setConfirmingSignOut(false)
                    reportSignOut(clearAndSignOut())
                  },
                },
              ]}
              onCancel={() => setConfirmingSignOut(false)}
            />
          </div>
        )}
      </ToolbarStoreContext>
      </NoteTypeStoreContext>
      </PaletteStoreContext>
      </AnimationStoreContext>
    </ShortcutStoreContext>
  ) : (
    <p className="m-auto p-4 text-center text-muted">
      {status === 'syncing' ? (uid ? '正在同步雲端檔案…' : '載入中…') : '無法開啟瀏覽器儲存空間，請確認瀏覽器允許網站儲存資料後重新整理。'}
    </p>
  )
}

function App() {
  const [user, setUser] = useState<User | null | undefined>(undefined)
  const [guest, setGuest] = useState(() => guestMode.isGuest())
  useVisualViewport()
  /** 登入後不再記住免登入，登出時回到登入畫面 */
  useEffect(
    () =>
      watchUser((next) => {
        if (next) {
          // 換到另一個帳號時工作區會卸載，先保存編輯中的內容
          commitEditing()
          guestMode.setGuest(false)
          setGuest(false)
        }
        setUser(next)
      }),
    [],
  )

  const useGuest = () => {
    guestMode.setGuest(true)
    setGuest(true)
  }

  return (
    <div className="fixed inset-x-0 top-[var(--app-top,0)] flex h-[var(--app-height,100%)]" style={{ fontFamily: FONT_FAMILY }}>
      {user === undefined ? (
        <p className="m-auto p-4 text-center text-muted">載入中…</p>
      ) : user === null && guest ? (
        <Workspace key="guest" uid={null} account="免登入" />
      ) : user === null ? (
        <SignInScreen onSignIn={signIn} onGuest={useGuest} />
      ) : (
        <Workspace key={user.uid} uid={user.uid} account={user.displayName ?? user.email ?? '我的帳號'} />
      )}
    </div>
  )
}

export default App
