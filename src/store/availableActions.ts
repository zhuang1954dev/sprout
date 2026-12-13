import type { EditorState } from './editorStore'
import { canSetAllCollapsed } from '../core/operations'
import { canSetNoteShown, canvasTargets, isNoteShown, subtreeTargets } from '../core/noteDisplay'
import type { NoteTypeSettings } from '../core/noteTypes'
import { relationsOf } from '../core/relations'
import { currentCanvas } from './editorStore'
import { canRedo, canUndo } from './history'

export interface AvailableActions {
  addChild: boolean
  addSibling: boolean
  delete: boolean
  addRelation: boolean
  connecting: boolean
  moveUp: boolean
  moveDown: boolean
  /** 搬到…：單選非根節點 */
  moveTo: boolean
  toggleCollapse: boolean
  collapsed: boolean
  expandAll: boolean
  collapseAll: boolean
  undo: boolean
  redo: boolean
}

export function getAvailableActions(state: EditorState): AvailableActions {
  const file = currentCanvas(state)
  const node = state.selectedId ? file.nodes[state.selectedId] : undefined
  const nonRoot = node !== undefined && node.parentId !== null
  const multi = state.selectedIds.length > 0
  const siblings = nonRoot && !multi ? file.nodes[node.parentId!].children : []
  const index = nonRoot && !multi ? siblings.indexOf(node.id) : -1
  return {
    addChild: node !== undefined,
    addSibling: nonRoot,
    delete: nonRoot || state.selectedRelationId !== null || state.selectedIds.some((id) => id !== file.rootId),
    addRelation: node !== undefined && Object.keys(file.nodes).length > 1,
    connecting: state.connecting,
    moveUp: index > 0,
    moveDown: index >= 0 && index < siblings.length - 1,
    moveTo: nonRoot && !multi,
    toggleCollapse: nonRoot && node.children.length > 0,
    collapsed: node?.collapsed ?? false,
    expandAll: canSetAllCollapsed(file, false),
    collapseAll: canSetAllCollapsed(file, true),
    undo: canUndo(state.history),
    redo: canRedo(state.history),
  }
}

export interface NoteDisplayActions {
  /** 選取的節點或關聯線有備註 */
  toggle: boolean
  /** 選取項目的備註目前展開 */
  shown: boolean
  showSubtree: boolean
  hideSubtree: boolean
  showAll: boolean
  hideAll: boolean
}

export function getNoteDisplayActions(state: EditorState, settings: NoteTypeSettings): NoteDisplayActions {
  const canvas = currentCanvas(state)
  const item = state.selectedRelationId
    ? relationsOf(canvas)[state.selectedRelationId]
    : state.selectedId
      ? canvas.nodes[state.selectedId]
      : undefined
  const subtree = state.selectedId ? subtreeTargets(canvas, state.selectedId) : []
  const all = canvasTargets(canvas)
  return {
    toggle: item?.note !== undefined,
    shown: item ? isNoteShown(item, settings) : false,
    showSubtree: canSetNoteShown(canvas, subtree, true, settings),
    hideSubtree: canSetNoteShown(canvas, subtree, false, settings),
    showAll: canSetNoteShown(canvas, all, true, settings),
    hideAll: canSetNoteShown(canvas, all, false, settings),
  }
}
