import { useState } from 'react'
import type { ChangeEvent, ReactNode } from 'react'
import type { NodeActionId } from '../../core/actionLayout'
import type { ShortcutAction } from '../../core/shortcuts'
import { bindingsOf } from '../../core/shortcuts'
import { getAvailableActions, getNoteDisplayActions } from '../../store/availableActions'
import type { EditorStore } from '../../store/editorStore'
import type { FileSession } from '../../store/fileSession'
import type { ShortcutStore } from '../../store/shortcutStore'
import { useEditorState, useShortcutSettings } from '../../store/useEditor'
import type { ClipData } from '../clipboardContent'
import { readClipboard, writeClipboard } from '../clipboardContent'
import { commitEditing, focusEditing, insertFormulaWhenEditing, insertWhenEditing, saveEditing, startEditingAtEnd } from '../editorBridge'
import type { IconName } from '../Icon'
import { isMobile } from '../mobile'
import { storeImage } from '../imageFile'
import { cutSelected, pasteAsChildren, selectedClipData } from '../nodeClipboard'
import { useShortcutCommand } from '../shortcutCommands'
import { comboLabel } from '../shortcutKeys'
import { showToast } from '../toast'

/** 選取項目的面板：樣式、標籤 */
export type Panel = 'style' | 'tag'

/** 動作列與「⋯」上的一個動作 */
export interface ItemAction {
  icon: IconName
  label: string
  /** 手機「更多」方塊上較短的文字 */
  shortLabel?: string
  /** 目前設定的第一組按鍵 */
  keys?: string
  enabled: boolean
  /** 開啟中或進行中 */
  pressed?: boolean
  run: () => void
}

export type RelationActionId = 'edit' | 'style' | 'delete'

export interface ItemActions {
  node: Record<NodeActionId, ItemAction>
  relation: Record<RelationActionId, ItemAction>
  /** 「編輯工具列」：editing 為編輯中，finish 為「完成」 */
  toolbar: { edit: ItemAction; editing: boolean; finish: () => void }
  /** 選擇圖片檔用，需放在畫面上 */
  imageInput: ReactNode
}

interface Options {
  store: EditorStore
  session: FileSession
  shortcuts: ShortcutStore
  panel: Panel | null
  onPanelChange: (panel: Panel | null) => void
}

/** 選取的節點或關聯線可以執行的動作；編輯中使用時先保存內容，仍在編輯中（換成其他節點或刪除時結束編輯） */
export function useItemActions({ store, session, shortcuts, panel, onPanelChange }: Options): ItemActions {
  const state = useEditorState(store)
  const available = getAvailableActions(state)
  const noteDisplay = getNoteDisplayActions(state)
  const settings = useShortcutSettings(shortcuts)
  const [imageInput, setImageInput] = useState<HTMLInputElement | null>(null)
  const editing = state.session !== null
  const hasNode = state.selectedId !== null
  const hasTarget = hasNode || state.selectedRelationId !== null
  const [toolbarEditing, setToolbarEditing] = useState(false)
  // 節點在其他裝置刪除等情況沒有動作列，結束編輯工具列
  if (toolbarEditing && !hasNode) setToolbarEditing(false)

  const keysOf = (action: ShortcutAction) => {
    const [first] = bindingsOf(settings, action)
    return first && comboLabel(first)
  }
  /** 保存編輯中的內容再執行 */
  const saved = (run: () => void) => () => {
    saveEditing()
    run()
  }
  /** 結束編輯再執行 */
  const committed = (run: () => void) => () => {
    commitEditing()
    run()
  }

  const edit = () => {
    const { session: current, selectedId, selectedRelationId } = store.getState()
    const target = selectedId ?? selectedRelationId
    if (current) focusEditing()
    else if (target) startEditingAtEnd(target)
  }
  /** 公式、圖片：編輯中插入在游標位置；只選取節點時進入編輯，插入在內容最後 */
  const startEditingSelected = () => {
    const { editingId, selectedId } = store.getState()
    if (editingId === null && selectedId !== null) startEditingAtEnd(selectedId)
  }
  const addFormula = () => {
    insertFormulaWhenEditing()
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
  const togglePanel = (next: Panel) => onPanelChange(panel === next ? null : next)
  const write = (data: ClipData | null) => {
    if (data) writeClipboard(data).catch(() => showToast('無法寫入剪貼簿'))
  }
  const paste = () => {
    readClipboard()
      .then((data) => pasteAsChildren(store, { load: session.loadImage, save: session.saveImage }, data))
      .catch(() => showToast('無法讀取剪貼簿，請允許網站讀取剪貼簿'))
  }

  /** 手機編輯節點時沒有動作列 */
  const canEditToolbar = hasNode && !(editing && isMobile())
  const editToolbar = () => {
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
    onPanelChange(null)
    setToolbarEditing(true)
  }
  const finishToolbar = () => {
    setToolbarEditing(false)
    if (store.getState().session) focusEditing()
  }
  useShortcutCommand('editToolbar', () => {
    if (!canEditToolbar) return false
    editToolbar()
  })
  useShortcutCommand('toggleStylePanel', () => {
    if (!hasTarget && panel !== 'style') return false
    togglePanel('style')
  })
  useShortcutCommand('tagNode', () => {
    if (!hasNode) return false
    togglePanel('tag')
  })
  useShortcutCommand('insertFormula', () => {
    if (!hasNode) return false
    addFormula()
  })
  useShortcutCommand('insertImage', () => {
    if (!hasNode || !imageInput) return false
    imageInput.click()
  })

  const editAction: ItemAction = { icon: 'rename', label: '編輯', keys: keysOf('startEditing'), enabled: hasTarget, pressed: editing, run: edit }
  const styleAction: ItemAction = {
    icon: 'palette',
    label: '樣式',
    keys: keysOf('toggleStylePanel'),
    enabled: hasTarget || panel === 'style',
    pressed: panel === 'style',
    run: saved(() => togglePanel('style')),
  }
  const deleteAction: ItemAction = {
    icon: 'delete',
    label: '刪除',
    keys: keysOf('deleteNode'),
    enabled: available.delete,
    run: committed(store.deleteSelected),
  }

  const node: Record<NodeActionId, ItemAction> = {
    edit: editAction,
    style: styleAction,
    delete: deleteAction,
    addChild: { icon: 'plus', label: '子節點', keys: keysOf('addChild'), enabled: available.addChild, run: committed(store.addChild) },
    addSibling: { icon: 'plus', label: '同層', keys: keysOf('addSibling'), enabled: available.addSibling, run: committed(store.addSibling) },
    moveTo: { icon: 'moveTo', label: '搬到…', keys: keysOf('moveTo'), enabled: available.moveTo, run: committed(store.startMoving) },
    moveUp: { icon: 'moveUp', label: '上移', keys: keysOf('moveUp'), enabled: available.moveUp, run: saved(() => store.moveSelected(-1)) },
    moveDown: { icon: 'moveDown', label: '下移', keys: keysOf('moveDown'), enabled: available.moveDown, run: saved(() => store.moveSelected(1)) },
    copy: { icon: 'copy', label: '複製', keys: comboLabel('Mod+C'), enabled: hasNode, run: saved(() => write(selectedClipData(store))) },
    cut: { icon: 'cut', label: '剪下', keys: comboLabel('Mod+X'), enabled: hasNode && available.delete, run: committed(() => write(cutSelected(store))) },
    paste: { icon: 'paste', label: '貼上', keys: comboLabel('Mod+V'), enabled: hasNode, run: committed(paste) },
    formula: { icon: 'formula', label: '公式', keys: keysOf('insertFormula'), enabled: hasNode, run: saved(addFormula) },
    image: { icon: 'image', label: '圖片', keys: keysOf('insertImage'), enabled: hasNode, run: saved(() => imageInput?.click()) },
    relation: {
      icon: 'relation',
      label: '關聯線',
      keys: keysOf('addRelation'),
      enabled: available.addRelation,
      run: saved(store.startConnecting),
    },
    tag: { icon: 'tag', label: '標籤', keys: keysOf('tagNode'), enabled: hasNode, pressed: panel === 'tag', run: saved(() => togglePanel('tag')) },
    unifyWidth: { icon: 'unifyWidth', label: '統一寬度', keys: keysOf('unifyWidth'), enabled: hasNode, run: committed(store.startUnifyWidth) },
    resetWidth: {
      icon: 'autoWidth',
      label: '恢復自動寬度',
      shortLabel: '自動寬度',
      keys: keysOf('resetWidth'),
      enabled: available.resetWidth,
      run: saved(store.resetWidth),
    },
    collapse: {
      icon: available.collapsed ? 'expandAll' : 'collapseAll',
      label: available.collapsed ? '展開' : '收合',
      keys: keysOf('toggleCollapsed'),
      enabled: available.toggleCollapse,
      run: saved(() => {
        const { selectedId } = store.getState()
        if (selectedId) store.setCollapsed(selectedId, !available.collapsed)
      }),
    },
    subtree: {
      icon: noteDisplay.subtreeExpand ? 'expandAll' : 'collapseAll',
      label: noteDisplay.subtreeExpand ? '展開子節點及其備註' : '收合子節點及其備註',
      shortLabel: '子節點備註',
      keys: keysOf('toggleSubtreeExpanded'),
      enabled: noteDisplay.subtree,
      run: saved(store.toggleSubtree),
    },
    subtreeAll: {
      icon: noteDisplay.subtreeAllExpand ? 'expandAll' : 'collapseAll',
      label: noteDisplay.subtreeAllExpand ? '展開全部子節點及其備註' : '收合全部子節點及其備註',
      shortLabel: '全部子節點',
      keys: keysOf('toggleSubtreeAllExpanded'),
      enabled: noteDisplay.subtree,
      run: saved(store.toggleSubtreeAll),
    },
    note: {
      icon: 'note',
      label: '顯示／隱藏備註',
      shortLabel: '備註',
      keys: keysOf('toggleNoteShown'),
      enabled: noteDisplay.toggle,
      run: saved(store.toggleNoteShown),
    },
  }

  return {
    node,
    relation: { edit: { ...editAction, label: '編輯文字' }, style: styleAction, delete: deleteAction },
    toolbar: {
      edit: { icon: 'sliders', label: '編輯工具列', keys: keysOf('editToolbar'), enabled: canEditToolbar, run: saved(editToolbar) },
      editing: toolbarEditing,
      finish: finishToolbar,
    },
    imageInput: <input ref={setImageInput} type="file" accept="image/*" hidden onChange={pickImage} />,
  }
}
