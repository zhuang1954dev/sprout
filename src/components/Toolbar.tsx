import { useCallback, useState } from 'react'
import type { ChangeEvent } from 'react'
import type { Layout } from '../core/model'
import type { ShortcutSettings } from '../core/shortcuts'
import type { EditorStore } from '../store/editorStore'
import type { FileSession } from '../store/fileSession'
import { NOTE_PANEL } from '../core/features'
import { getAvailableActions, getNoteDisplayActions } from '../store/availableActions'
import { currentCanvas, currentFile } from '../store/editorStore'
import { useEditorState } from '../store/useEditor'
import { commitEditing, indentEditing, insertWhenEditing, moveEditing, openLinkEditing, requestFormula, startEditingAtEnd } from './editorBridge'
import { storeImage } from './imageFile'
import { Icon, type IconName } from './Icon'
import { MoreSheet, type MoreGroup } from './MoreSheet'
import { useShortcutCommand } from './shortcutCommands'
import { useShortcutKeys, withKey } from './shortcutKeys'
import { cutSelected, pasteAsChildren, selectedClipData } from './nodeClipboard'
import { readClipboard, writeClipboard } from './clipboardContent'
import { showToast } from './toast'

const LAYOUT_NAMES: Record<Layout, string> = { mindmap: '心智圖', logic: '邏輯圖' }
const LAYOUTS: Layout[] = ['mindmap', 'logic']

/** 樣式、標籤在側欄，更多在手機底部 */
export type Panel = 'style' | 'tag' | 'manageTags' | 'more'

interface ActionSpec {
  icon: IconName
  label: string
  title: string
  enabled: boolean
  run: () => void
  pressed?: boolean
  /** 編輯中按下時不結束編輯 */
  keepEditing?: boolean
}

/** 桌面頂端列的圖示按鈕 */
const iconButton =
  'flex size-9 cursor-pointer items-center justify-center rounded-lg border-none bg-transparent p-0 text-icon hover:enabled:not-aria-pressed:bg-hover disabled:cursor-default disabled:text-faint aria-pressed:bg-accent-soft aria-pressed:text-accent-strong'

/** 手機操作列的圖示＋文字按鈕 */
const barButton =
  'flex h-14 min-w-0 flex-1 cursor-pointer flex-col items-center justify-center gap-0.75 rounded-xl border-none bg-transparent p-0 font-family-inherit text-11 text-icon disabled:cursor-default disabled:text-faint aria-pressed:bg-accent-soft aria-pressed:text-accent-strong'

/** 手機頂端列的圖示按鈕 */
const headerButton =
  'flex size-11 flex-none cursor-pointer items-center justify-center rounded-xl border-none bg-transparent p-0 text-icon disabled:cursor-default disabled:text-faint'

function press(action: ActionSpec) {
  if (!action.keepEditing) commitEditing()
  action.run()
}

function ActionButton({ action, className, withLabel, size }: { action: ActionSpec; className: string; withLabel?: boolean; size?: number }) {
  return (
    <button
      type="button"
      title={action.title}
      aria-label={withLabel ? undefined : action.label}
      className={className}
      disabled={!action.enabled}
      aria-pressed={action.pressed}
      onMouseDown={(e) => e.preventDefault()}
      onClick={() => press(action)}
    >
      <Icon name={action.icon} size={size} />
      {withLabel && action.label}
    </button>
  )
}

/** 上一步、下一步；編輯中逐步退回輸入的內容，仍在編輯中 */
function historyActions(
  store: EditorStore,
  available: ReturnType<typeof getAvailableActions>,
  editing: boolean,
  keys: ShortcutSettings,
): ActionSpec[] {
  return [
    { icon: 'undo', label: '上一步', title: withKey('上一步', keys, editing ? 'editUndo' : 'undo'), enabled: available.undo, keepEditing: editing, run: editing ? () => moveEditing('undo') : store.undo },
    { icon: 'redo', label: '下一步', title: withKey('下一步', keys, editing ? 'editRedo' : 'redo'), enabled: available.redo, keepEditing: editing, run: editing ? () => moveEditing('redo') : store.redo },
  ]
}

/** 手機頂端列右側的上一步、下一步 */
export function MobileHistory({ store }: { store: EditorStore }) {
  const state = useEditorState(store)
  const keys = useShortcutKeys()
  return (
    <>
      {historyActions(store, getAvailableActions(state), state.session !== null, keys).map((action) => (
        <ActionButton key={action.label} action={action} className={headerButton} size={22} />
      ))}
    </>
  )
}

interface Props {
  store: EditorStore
  session: FileSession
  panel: Panel | null
  onPanelChange: (panel: Panel | null) => void
  noteOpen: boolean
  onNoteOpenChange: (open: boolean) => void
}

export function Toolbar({ store, session, panel, onPanelChange: setPanel, noteOpen, onNoteOpenChange: setNoteOpen }: Props) {
  const state = useEditorState(store)
  const available = getAvailableActions(state)
  const noteDisplay = getNoteDisplayActions(state)
  const keys = useShortcutKeys()
  const toggleLabel = available.collapsed ? '展開' : '收合'
  const canvas = currentCanvas(state)
  const otherLayout: Layout = canvas.layout === 'mindmap' ? 'logic' : 'mindmap'
  const editing = state.editingId !== null
  const close = useCallback(() => setPanel(null), [setPanel])

  const toggleCollapse = () => {
    const { selectedId } = store.getState()
    if (selectedId) store.setCollapsed(selectedId, !available.collapsed)
  }

  const togglePanel = (next: Panel) => setPanel(panel === next ? null : next)
  const hasTarget = state.selectedId !== null || state.selectedRelationId !== null
  /** 公式、圖片：編輯中插入在游標位置；只選取節點時進入編輯，插入在內容最後 */
  const canInsert = editing || state.selectedId !== null
  const [imageInput, setImageInput] = useState<HTMLInputElement | null>(null)
  const startEditingSelected = () => {
    const { editingId, selectedId } = store.getState()
    if (editingId === null && selectedId !== null) startEditingAtEnd(selectedId)
  }
  const addFormula = () => {
    requestFormula()
    startEditingSelected()
  }
  const pickImage = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    storeImage(session.saveImage, file).then(
      (image) => {
        insertWhenEditing([image])
        startEditingSelected()
      },
      () => showToast('無法加入圖片，請換一張圖片再試一次。'),
    )
  }

  useShortcutCommand('toggleStylePanel', () => {
    if (!hasTarget && panel !== 'style') return false
    togglePanel('style')
  })
  const hasNode = state.selectedId !== null
  useShortcutCommand('tagNode', () => {
    if (!hasNode) return false
    togglePanel('tag')
  })
  useShortcutCommand('insertFormula', () => {
    if (!canInsert) return false
    addFormula()
  })
  useShortcutCommand('toggleLayout', () => store.setLayout(otherLayout))
  useShortcutCommand('insertImage', () => {
    if (!canInsert || !imageInput) return false
    imageInput.click()
  })

  const nodeActions: ActionSpec[] = [
    { icon: 'child', label: '子節點', title: withKey('新增子節點', keys, 'addChild'), enabled: available.addChild, run: store.addChild },
    { icon: 'sibling', label: '同層', title: withKey('新增同層節點', keys, 'addSibling'), enabled: available.addSibling, run: store.addSibling },
    { icon: 'delete', label: '刪除', title: withKey('刪除', keys, 'deleteNode'), enabled: available.delete, run: store.deleteSelected },
  ]
  const collapseAction: ActionSpec = {
    icon: available.collapsed ? 'expand' : 'collapse',
    label: toggleLabel,
    title: withKey(toggleLabel, keys, 'toggleCollapsed'),
    enabled: available.toggleCollapse,
    run: toggleCollapse,
  }
  const editingActions: ActionSpec[] = [
    { icon: 'indent', label: '增加縮排', title: withKey('增加行首縮排', keys, 'indent'), enabled: true, keepEditing: true, run: () => indentEditing('indent') },
    { icon: 'outdent', label: '減少縮排', title: withKey('減少行首縮排', keys, 'outdent'), enabled: true, keepEditing: true, run: () => indentEditing('outdent') },
    { icon: 'link', label: '連結', title: withKey('插入或修改連結', keys, 'insertLink'), enabled: true, keepEditing: true, run: openLinkEditing },
  ]
  const relationAction: ActionSpec = {
    icon: 'relation',
    label: '關聯線',
    title: withKey('新增關聯線', keys, 'addRelation'),
    enabled: available.addRelation && !editing,
    pressed: available.connecting,
    run: () => (available.connecting ? store.cancelConnecting() : store.startConnecting()),
  }
  const panelActions: ActionSpec[] = [
    { icon: 'style', label: '樣式', title: withKey('樣式', keys, 'toggleStylePanel'), enabled: hasTarget || panel === 'style', keepEditing: true, pressed: panel === 'style', run: () => togglePanel('style') },
    {
      icon: 'formula',
      label: '公式',
      title: editing ? '插入公式' : withKey('加入公式（進入編輯，加在內容最後）', keys, 'insertFormula'),
      enabled: canInsert,
      keepEditing: true,
      run: addFormula,
    },
    {
      icon: 'image',
      label: '圖片',
      title: editing ? '插入圖片' : withKey('加入圖片（進入編輯，加在內容最後）', keys, 'insertImage'),
      enabled: canInsert,
      keepEditing: true,
      run: () => imageInput?.click(),
    },
    ...(NOTE_PANEL
      ? [
          {
            icon: 'note' as const,
            label: '備註',
            title: '備註',
            enabled: hasTarget,
            pressed: noteOpen,
            keepEditing: true,
            run: () => setNoteOpen(!noteOpen),
          },
        ]
      : []),
    { icon: 'tag', label: '標籤', title: withKey('標籤', keys, 'tagNode'), enabled: hasNode, pressed: panel === 'tag', run: () => togglePanel('tag') },
  ]

  const noteToggleLabel = noteDisplay.shown ? '隱藏備註' : '顯示備註'
  const subtreeLabel = noteDisplay.subtreeExpand ? '展開子節點及其備註' : '收合子節點及其備註'
  const subtreeAction: ActionSpec = {
    icon: noteDisplay.subtreeExpand ? 'noteShow' : 'noteHide',
    label: subtreeLabel,
    title: withKey(subtreeLabel, keys, 'toggleSubtreeExpanded'),
    enabled: noteDisplay.subtree,
    run: store.toggleSubtree,
  }
  const subtreeAllLabel = noteDisplay.subtreeAllExpand ? '展開全部子節點及其備註' : '收合全部子節點及其備註'
  const subtreeAllAction: ActionSpec = {
    icon: noteDisplay.subtreeAllExpand ? 'subtreeAllShow' : 'subtreeAllHide',
    label: subtreeAllLabel,
    title: withKey(subtreeAllLabel, keys, 'toggleSubtreeAllExpanded'),
    enabled: noteDisplay.subtree,
    run: store.toggleSubtreeAll,
  }
  const noteActions: ActionSpec[] = [
    { icon: 'note', label: noteToggleLabel, title: withKey(noteToggleLabel, keys, 'toggleNoteShown'), enabled: noteDisplay.toggle, run: store.toggleNoteShown },
    { icon: 'noteShowAll', label: '全部展開備註', title: withKey('全部展開備註', keys, 'showAllNotes'), enabled: noteDisplay.showAll, run: () => store.setAllNoteShown(true) },
    { icon: 'noteHideAll', label: '全部收起備註', title: withKey('全部收起備註', keys, 'hideAllNotes'), enabled: noteDisplay.hideAll, run: () => store.setAllNoteShown(false) },
  ]

  const desktopGroups: { name: string; actions: ActionSpec[] }[] = [
    { name: '節點', actions: nodeActions },
    { name: '子節點及其備註', actions: [subtreeAction, subtreeAllAction] },
    {
      name: '收合',
      actions: [
        collapseAction,
        { icon: 'expandAll', label: '全部展開', title: withKey('全部展開', keys, 'toggleAllCollapsed'), enabled: available.expandAll, run: () => store.setAllCollapsed(false) },
        { icon: 'collapseAll', label: '全部收合', title: withKey('全部收合', keys, 'toggleAllCollapsed'), enabled: available.collapseAll, run: () => store.setAllCollapsed(true) },
      ],
    },
    { name: '備註顯示', actions: noteActions },
    { name: '歷史', actions: historyActions(store, available, state.session !== null, keys) },
    ...(editing ? [{ name: '編輯', actions: editingActions }] : []),
  ]

  const mobileActions: ActionSpec[] = [
    ...nodeActions,
    collapseAction,
    panelActions[0],
    {
      icon: 'more',
      label: '更多',
      title: '更多功能',
      enabled: true,
      pressed: panel === 'more',
      run: () => setPanel(panel === 'more' ? null : 'more'),
    },
  ]

  const imageIo = { load: session.loadImage, save: session.saveImage }
  const copyToClipboard = (data: ReturnType<typeof selectedClipData>) => {
    close()
    if (data) writeClipboard(data).catch(() => showToast('無法寫入剪貼簿'))
  }
  const pasteFromClipboard = () => {
    close()
    readClipboard()
      .then((data) => pasteAsChildren(store, imageIo, data))
      .catch(() => showToast('無法讀取剪貼簿，請允許網站讀取剪貼簿'))
  }
  const hasSelection = state.selectedId !== null
  const thenClose = (run: () => void) => () => {
    run()
    close()
  }
  const moreGroups: MoreGroup[] = [
    {
      name: '收合',
      items: [
        { icon: subtreeAction.icon, label: '子節點及備註', title: subtreeLabel, disabled: !noteDisplay.subtree, run: thenClose(store.toggleSubtree) },
        { icon: subtreeAllAction.icon, label: '全部子節點及備註', title: subtreeAllLabel, disabled: !noteDisplay.subtree, run: thenClose(store.toggleSubtreeAll) },
        { icon: 'expandAll', label: '全部展開', disabled: !available.expandAll, run: thenClose(() => store.setAllCollapsed(false)) },
        { icon: 'collapseAll', label: '全部收合', disabled: !available.collapseAll, run: thenClose(() => store.setAllCollapsed(true)) },
      ],
    },
    {
      name: '備註顯示',
      items: [
        { icon: 'note', label: noteDisplay.shown ? '隱藏' : '顯示', title: noteToggleLabel, disabled: !noteDisplay.toggle, run: thenClose(store.toggleNoteShown) },
        { icon: 'noteShowAll', label: '全部展開', title: '全部展開備註', disabled: !noteDisplay.showAll, run: thenClose(() => store.setAllNoteShown(true)) },
        { icon: 'noteHideAll', label: '全部收起', title: '全部收起備註', disabled: !noteDisplay.hideAll, run: thenClose(() => store.setAllNoteShown(false)) },
      ],
    },
    {
      name: '剪貼簿',
      items: [
        { icon: 'copy', label: '複製', disabled: !hasSelection, run: () => copyToClipboard(selectedClipData(store)) },
        { icon: 'cut', label: '剪下', disabled: !hasSelection || !available.delete, run: () => copyToClipboard(cutSelected(store)) },
        { icon: 'paste', label: '貼上', disabled: !hasSelection, run: pasteFromClipboard },
      ],
    },
    {
      name: '移動節點',
      items: [
        { icon: 'moveUp', label: '上移', disabled: !available.moveUp, run: () => store.moveSelected(-1) },
        { icon: 'moveDown', label: '下移', disabled: !available.moveDown, run: () => store.moveSelected(1) },
        { icon: 'moveTo', label: '搬到…', title: withKey('搬到…', keys, 'moveTo'), disabled: !available.moveTo, run: thenClose(() => {
          commitEditing()
          store.startMoving()
        }) },
      ],
    },
    {
      name: '插入內容',
      items: [
        { icon: 'formula', label: '公式', disabled: !canInsert, run: thenClose(addFormula) },
        { icon: 'image', label: '圖片', disabled: !canInsert, run: thenClose(() => imageInput?.click()) },
        { icon: 'relation', label: '關聯線', disabled: editing || !available.addRelation, run: thenClose(store.startConnecting) },
        ...(NOTE_PANEL ? [{ icon: 'note' as const, label: '備註', disabled: !hasTarget, run: thenClose(() => setNoteOpen(true)) }] : []),
        { icon: 'tag', label: '標籤', disabled: !hasNode, run: () => setPanel('tag') },
      ],
    },
    {
      name: '畫布',
      items: [
        {
          icon: 'layout',
          label: `版面：${LAYOUT_NAMES[canvas.layout]}`,
          title: `切換為${LAYOUT_NAMES[otherLayout]}`,
          run: thenClose(() => store.setLayout(otherLayout)),
        },
      ],
    },
  ]

  const chooseLayout = (layout: Layout) => {
    commitEditing()
    if (layout !== canvas.layout) store.setLayout(layout)
  }

  return (
    <div
      className="relative z-10 flex-none border-b border-b-line-soft bg-surface mobile:border-t mobile:border-b-0 mobile:border-t-line-soft mobile:bg-white"
      role="toolbar"
    >
      <div className="flex h-13 items-center gap-1.5 pr-3 pl-4 mobile:hidden">
        <div className="mr-3 min-w-0 truncate text-14 text-subtle">
          {currentFile(state).title} <span className="text-faint">/</span> <span className="text-ink">{canvas.title}</span>
        </div>
        {desktopGroups.map((group) => (
          <div key={group.name} role="group" aria-label={group.name} className="flex flex-none gap-0.5 border-l border-l-line-soft px-1.5">
            {group.actions.map((action) => (
              <ActionButton key={action.label} action={action} className={iconButton} />
            ))}
          </div>
        ))}
        <div className="ml-auto flex flex-none items-center gap-2.5">
          <div role="group" aria-label="版面" className="flex rounded-lg bg-segment p-0.75">
            {LAYOUTS.map((layout) => (
              <button
                key={layout}
                type="button"
                title={layout === otherLayout ? withKey(`切換為${LAYOUT_NAMES[layout]}`, keys, 'toggleLayout') : `切換為${LAYOUT_NAMES[layout]}`}
                aria-pressed={canvas.layout === layout}
                className="h-7.5 cursor-pointer rounded-md border-none bg-transparent px-3 font-family-inherit text-13 text-muted aria-pressed:bg-white aria-pressed:text-ink aria-pressed:shadow-segment"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => chooseLayout(layout)}
              >
                {LAYOUT_NAMES[layout]}
              </button>
            ))}
          </div>
          <div role="group" aria-label="面板" className="flex gap-0.5 border-l border-l-line-soft pl-2.5">
            {[relationAction, ...panelActions].map((action) => (
              <ActionButton key={action.label} action={action} className={iconButton} />
            ))}
          </div>
        </div>
      </div>
      <div className="hidden mobile:block">
        <div className="flex gap-0.5 px-1.5 pt-1.5 pb-[calc(--spacing(1.5)+env(safe-area-inset-bottom))]">
          {mobileActions.map((action) => (
            <ActionButton key={action.label} action={action} className={barButton} withLabel size={22} />
          ))}
        </div>
      </div>
      {panel === 'more' && <MoreSheet groups={moreGroups} onClose={close} />}
      <input ref={setImageInput} type="file" accept="image/*" hidden onChange={pickImage} />
    </div>
  )
}
