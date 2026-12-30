import { useEffect, useRef } from 'react'
import type { NodeBox } from '../core/layout'
import type { Direction } from '../core/navigation'
import { findNeighbor } from '../core/navigation'
import { canSetAllCollapsed } from '../core/operations'
import type { ShortcutAction } from '../core/shortcuts'
import { comboFromEvent, matchAction } from '../core/shortcuts'
import type { EditorStore } from '../store/editorStore'
import { currentCanvas } from '../store/editorStore'
import { moveToTarget } from './canvasActions'
import { escapeEditing, runEditingAction } from './editorBridge'
import { runShortcutCommand } from './shortcutCommands'
import { useShortcutStore } from './shortcutKeys'

const SELECT_DIRECTIONS: Partial<Record<ShortcutAction, Direction>> = {
  selectUp: 'up',
  selectDown: 'down',
  selectLeft: 'left',
  selectRight: 'right',
}

/** 選取關聯線時有作用的動作 */
const RELATION_ACTIONS = new Set<ShortcutAction>([
  'startEditing',
  'deleteNode',
  'toggleAllCollapsed',
  'toggleNoteShown',
  'showAllNotes',
  'hideAllNotes',
  'undo',
  'redo',
  'search',
  'toggleStylePanel',
  'styleBeside',
  'styleRight',
  'toggleLayout',
  'centerView',
  'zoomIn',
  'zoomOut',
])

/** 編輯中焦點不在編輯區時仍有作用的動作 */
const EDITING_ACTIONS = new Set<ShortcutAction>(['finishEditing', 'editUndo', 'editRedo'])

/** 不能打字的輸入元件（例如透明度滑桿） */
const NON_TEXT_INPUT = 'input:is([type="range"], [type="color"], [type="checkbox"], [type="radio"], [type="file"])'

export function isTextInput(target: EventTarget | null): boolean {
  return target instanceof Element && !target.matches(NON_TEXT_INPUT) && target.closest('input, textarea, [contenteditable="true"]') !== null
}

/** 焦點在滑桿等元件上時，沒有 Ctrl/⌘ 的按鍵留給元件（例如方向鍵調整滑桿） */
function isControlKey(e: KeyboardEvent): boolean {
  return e.target instanceof Element && e.target.matches(NON_TEXT_INPUT) && !e.ctrlKey && !e.metaKey
}

/** startEditingAtEnd：進入編輯並把游標放在內容最後；openSearch：開啟搜尋列；finishUnifyWidth：統一寬度的「完成」 */
export function useShortcuts(
  store: EditorStore,
  boxes: Record<string, NodeBox>,
  startEditingAtEnd: (id: string) => void,
  startLabelEditing: (relationId: string) => void,
  openSearch: () => void,
  finishUnifyWidth: () => void,
) {
  const shortcuts = useShortcutStore()
  const boxesRef = useRef(boxes)
  const startRef = useRef(startEditingAtEnd)
  const labelRef = useRef(startLabelEditing)
  const searchRef = useRef(openSearch)
  const finishRef = useRef(finishUnifyWidth)

  useEffect(() => {
    boxesRef.current = boxes
    startRef.current = startEditingAtEnd
    labelRef.current = startLabelEditing
    searchRef.current = openSearch
    finishRef.current = finishUnifyWidth
  }, [boxes, startEditingAtEnd, startLabelEditing, openSearch, finishUnifyWidth])

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.isComposing || e.defaultPrevented || isTextInput(e.target)) return
      const state = store.getState()
      const combo = comboFromEvent(e)
      if (state.session) {
        // 編輯中焦點不在編輯區（例如側欄、滑桿）時，仍可結束編輯與逐步退回，其他快捷鍵沒有作用
        const editAction = matchAction(shortcuts.getState(), 'editing', combo)
        if (e.key === 'Escape') {
          e.preventDefault()
          escapeEditing()
        } else if (editAction && EDITING_ACTIONS.has(editAction)) {
          e.preventDefault()
          runEditingAction(editAction)
        }
        return
      }
      if (isControlKey(e)) return
      const action = matchAction(shortcuts.getState(), 'node', combo)
      if (state.widthPicks) {
        // 統一寬度中只有確認目標（完成）與 Esc 有作用
        if (e.key === 'Escape') {
          e.preventDefault()
          store.cancelUnifyWidth()
        } else if (matchAction(shortcuts.getState(), 'target', combo) === 'confirmTarget') {
          e.preventDefault()
          finishRef.current()
        }
        return
      }
      if (state.moving) {
        // 選擇目標中只有選取方向（移動目標）、確認目標與 Esc 有作用
        const direction = action && SELECT_DIRECTIONS[action]
        if (e.key === 'Escape') {
          e.preventDefault()
          store.cancelMoving()
        } else if (matchAction(shortcuts.getState(), 'target', combo) === 'confirmTarget') {
          e.preventDefault()
          if (state.moveTargetId) moveToTarget(store, state.moveTargetId)
        } else if (direction) {
          e.preventDefault()
          const from = state.moveTargetId ?? state.selectedId
          const next = from ? findNeighbor(currentCanvas(state), boxesRef.current, from, direction) : null
          if (next) store.setMoveTarget(next)
        }
        return
      }
      if (state.connecting) {
        // 連線模式中只接受 Esc（取消）與復原／重做
        if (e.key === 'Escape') {
          e.preventDefault()
          store.cancelConnecting()
        } else if (action === 'undo' || action === 'redo') {
          e.preventDefault()
          store.cancelConnecting()
          if (action === 'undo') store.undo()
          else store.redo()
        }
        return
      }
      if (!action) return
      if (state.selectedRelationId !== null && !RELATION_ACTIONS.has(action)) return
      e.preventDefault()

      const direction = SELECT_DIRECTIONS[action]
      if (direction) {
        const file = currentCanvas(state)
        if (state.selectedId === null) {
          store.select(file.rootId)
          return
        }
        const next = findNeighbor(file, boxesRef.current, state.selectedId, direction)
        if (next) store.select(next)
        return
      }

      switch (action) {
        case 'startEditing':
          if (state.selectedRelationId) labelRef.current(state.selectedRelationId)
          else if (state.selectedId) startRef.current(state.selectedId)
          break
        case 'addChild':
          store.addChild()
          break
        case 'addSibling':
          store.addSibling()
          break
        case 'deleteNode':
          store.deleteSelected()
          break
        case 'moveUp':
          store.moveSelected(-1)
          break
        case 'moveTo':
          store.startMoving()
          break
        case 'unifyWidth':
          store.startUnifyWidth()
          break
        case 'resetWidth':
          store.resetWidth()
          break
        case 'moveDown':
          store.moveSelected(1)
          break
        case 'toggleCollapsed': {
          const node = state.selectedId ? currentCanvas(state).nodes[state.selectedId] : null
          if (node && node.parentId !== null && node.children.length > 0) store.setCollapsed(node.id, !node.collapsed)
          break
        }
        case 'toggleAllCollapsed':
          store.setAllCollapsed(!canSetAllCollapsed(currentCanvas(state), false))
          break
        case 'toggleNoteShown':
          store.toggleNoteShown()
          break
        case 'toggleSubtreeExpanded':
          store.toggleSubtree()
          break
        case 'toggleSubtreeAllExpanded':
          store.toggleSubtreeAll()
          break
        case 'showAllNotes':
          store.setAllNoteShown(true)
          break
        case 'hideAllNotes':
          store.setAllNoteShown(false)
          break
        case 'addRelation':
          store.startConnecting()
          break
        case 'undo':
          store.undo()
          break
        case 'redo':
          store.redo()
          break
        case 'search':
          searchRef.current()
          break
        default:
          runShortcutCommand(action)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [store, shortcuts])
}
