import type { EditorStore } from '../../../store/editorStore'
import type { HistoryScope } from '../../../store/historyScope'
import { useEditorState } from '../../../store/useEditor'
import { ActionButton } from '../../page/ActionButton'
import { useShortcutCommand } from '../../shortcutCommands'
import { useShortcutKeys, withKey } from '../../shortcutKeys'

/** 整頁標題列的上一步、下一步，快捷鍵也有作用；只在 scope 的範圍內退回與重做 */
export function HistoryButtons({ store, scope }: { store: EditorStore; scope: HistoryScope }) {
  const { history } = useEditorState(store)
  const keys = useShortcutKeys()
  const canUndo = scope.canUndo(history)
  const canRedo = scope.canRedo(history)
  useShortcutCommand('undo', () => (canUndo ? store.undo() : false))
  useShortcutCommand('redo', () => (canRedo ? store.redo() : false))
  return (
    <>
      <ActionButton icon="undo" label="上一步" title={withKey('上一步', keys, 'undo')} layout="icon" disabled={!canUndo} onClick={store.undo} />
      <ActionButton icon="redo" label="下一步" title={withKey('下一步', keys, 'redo')} layout="icon" disabled={!canRedo} onClick={store.redo} />
    </>
  )
}
