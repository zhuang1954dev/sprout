import type { NodeActionId } from '../../core/actionLayout'
import type { ShortcutAction } from '../../core/shortcuts'
import { definitionOf } from '../../core/shortcuts'
import { getAvailableActions, getNoteDisplayActions } from '../../store/availableActions'
import type { EditorState, EditorStore } from '../../store/editorStore'
import { currentCanvas } from '../../store/editorStore'
import type { ItemActions } from '../actions/useItemActions'
import { moveEditing, saveEditing } from '../editorBridge'
import type { IconName } from '../Icon'
import { runShortcutCommand } from '../shortcutCommands'

/** 可以從輸入框執行的動作 */
export interface SearchAction {
  id: string
  icon?: IconName
  label: string
  /** 目前不能用的原因；可以使用時省略 */
  reason?: string
  run: () => void
}

/** 動作列上的簡稱在清單中換成完整的名稱 */
const FULL_NAMES: Partial<Record<NodeActionId, ShortcutAction>> = {
  edit: 'startEditing',
  addChild: 'addChild',
  addSibling: 'addSibling',
  relation: 'addRelation',
  tag: 'tagNode',
  formula: 'insertFormula',
  image: 'insertImage',
}

/** 選取節點後仍不能用的原因；沒有列出的只有中心主題不能使用 */
const NODE_REASONS: Partial<Record<NodeActionId, string>> = {
  moveUp: '已經在最上面',
  moveDown: '已經在最下面',
  relation: '沒有其他節點',
  resetWidth: '已經是自動寬度',
  collapse: '沒有子節點',
  subtree: '沒有子節點與備註',
  subtreeAll: '沒有子節點與備註',
  note: '沒有備註',
}

function nodeActions(state: EditorState, actions: ItemActions): SearchAction[] {
  const { selectedId, selectedRelationId } = state
  const isRoot = selectedId === currentCanvas(state).rootId
  const reasonOf = (id: NodeActionId): string => {
    if (selectedId === null) return '先選取節點'
    const always = id === 'relation' || id === 'resetWidth' || id === 'subtree' || id === 'subtreeAll' || id === 'note'
    return (!isRoot || always ? NODE_REASONS[id] : undefined) ?? '中心主題不能使用'
  }
  return (Object.keys(actions.node) as NodeActionId[]).map((id) => {
    // 選取關聯線時，編輯、樣式、刪除作用在關聯線
    const action = selectedRelationId && (id === 'edit' || id === 'style' || id === 'delete') ? actions.relation[id] : actions.node[id]
    const name = FULL_NAMES[id]
    return {
      id,
      icon: action.icon,
      label: name && !selectedRelationId ? definitionOf(name).label : action.label,
      reason: action.enabled ? undefined : reasonOf(id),
      run: action.run,
    }
  })
}

/** 由其他元件註冊的動作，名稱同快捷鍵設定 */
export function commandAction(action: ShortcutAction, icon?: IconName): SearchAction {
  return { id: action, icon, label: definitionOf(action).label, run: () => runShortcutCommand(action) }
}

/** 選取項目與整張畫布的動作；編輯中先保存內容，仍在編輯中 */
export function canvasSearchActions(
  store: EditorStore,
  state: EditorState,
  actions: ItemActions,
  view: { max: boolean; min: boolean; centerNode: boolean },
): SearchAction[] {
  const available = getAvailableActions(state)
  const notes = getNoteDisplayActions(state)
  const { layout } = currentCanvas(state)
  const editing = state.session !== null
  const action = (id: string, icon: IconName, label: string, enabled: boolean, reason: string, run: () => void): SearchAction => ({
    id,
    icon,
    label,
    reason: enabled ? undefined : reason,
    run: () => {
      saveEditing()
      run()
    },
  })
  return [
    ...nodeActions(state, actions),
    { ...commandAction('editToolbar', 'sliders'), reason: actions.toolbar.edit.enabled ? undefined : '先選取節點' },
    action('expandAll', 'expandAll', '全部展開', available.expandAll, '已經全部展開', () => store.setAllCollapsed(false)),
    action('collapseAll', 'collapseAll', '全部收合', available.collapseAll, '已經全部收合', () => store.setAllCollapsed(true)),
    action('showAllNotes', 'noteShowAll', '全部展開備註', notes.showAll, '沒有收起的備註', () => store.setAllNoteShown(true)),
    action('hideAllNotes', 'noteHideAll', '全部收起備註', notes.hideAll, '沒有展開的備註', () => store.setAllNoteShown(false)),
    action('undo', 'undo', '上一步', available.undo, '沒有上一步', editing ? () => moveEditing('undo') : store.undo),
    action('redo', 'redo', '下一步', available.redo, '沒有下一步', editing ? () => moveEditing('redo') : store.redo),
    action('layout', layout === 'mindmap' ? 'logic' : 'mindmap', layout === 'mindmap' ? '切換成邏輯圖' : '切換成心智圖', true, '', () =>
      store.setLayout(layout === 'mindmap' ? 'logic' : 'mindmap'),
    ),
    commandAction('centerView', 'centerView'),
    { ...commandAction('centerNode', 'centerNode'), reason: view.centerNode ? undefined : '先選取節點' },
    { ...commandAction('zoomIn', 'plus'), reason: view.max ? '已經是最大' : undefined },
    { ...commandAction('zoomOut', 'zoomOut'), reason: view.min ? '已經是最小' : undefined },
    commandAction('tagFilter', 'tag'),
    commandAction('styleBeside', 'palette'),
    commandAction('styleRight', 'palette'),
  ]
}
