import type { MouseEvent } from 'react'
import type { EditorStore } from '../../store/editorStore'
import { getAvailableActions, getNoteDisplayActions } from '../../store/availableActions'
import type { FileSession } from '../../store/fileSession'
import type { FolderSession } from '../../store/folderSession'
import { useEditorState } from '../../store/useEditor'
import { moveEditing, saveEditing } from '../editorBridge'
import { ActionButton } from '../page/ActionButton'
import { useShortcutKeys, withKey } from '../shortcutKeys'
import { Bar, BarDivider } from './Bar'
import { LayoutMenu } from './LayoutMenu'
import type { MainMenuActions } from './MainMenu'
import { MainMenu } from './MainMenu'
import { Names } from './Names'
import { SyncWarning } from './SyncWarning'

interface Props {
  store: EditorStore
  session: FileSession
  folders: FolderSession
  menu: MainMenuActions
  onOpenFile: (id: string) => void
  onRenameInFiles: () => void
  markdownOpen: boolean
  onToggleMarkdown: () => void
  /** 太大而無法同步的檔案名稱 */
  tooLarge: readonly string[]
}

/** 按按鈕時，焦點與游標留在編輯區 */
const keepFocus = (e: MouseEvent) => {
  if (!(e.target as Element).closest('input')) e.preventDefault()
}

/** 固定在畫布上方的三組按鈕：左上角、上方中間（手機在第二列）、右上角 */
export function MainBars({ store, session, folders, menu, onOpenFile, onRenameInFiles, markdownOpen, onToggleMarkdown, tooLarge }: Props) {
  return (
    <div
      className="pointer-events-none absolute inset-x-4 top-4 grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-start gap-2 mobile:inset-x-3 mobile:top-3 mobile:grid-cols-[minmax(0,1fr)_auto]"
      onMouseDown={keepFocus}
    >
      <Bar label="檔案與畫布" className="max-w-full justify-self-start">
        <MainMenu {...menu} />
        <BarDivider />
        <Names store={store} session={session} folders={folders} onOpenFile={onOpenFile} onRenameInFiles={onRenameInFiles} />
        <span className="contents mobile:hidden">
          <BarDivider />
        </span>
        <LayoutMenu store={store} />
      </Bar>
      <CollapseBar store={store} />
      <HistoryBar store={store} markdownOpen={markdownOpen} onToggleMarkdown={onToggleMarkdown} />
      {tooLarge.length > 0 && <SyncWarning titles={tooLarge} />}
    </div>
  )
}

/** 全部收合／全部展開、顯示備註／隱藏備註：作用在整張心智圖，各用一個按鈕切換 */
function CollapseBar({ store }: { store: EditorStore }) {
  const state = useEditorState(store)
  const keys = useShortcutKeys()
  const { expandAll, collapseAll } = getAvailableActions(state)
  const { showAll, hideAll } = getNoteDisplayActions(state)
  const hiding = hideAll && !showAll
  const collapse = expandAll ? '全部展開' : '全部收合'
  const note = hiding ? '隱藏備註' : '顯示備註'
  return (
    <Bar label="收合與備註" className="mobile:col-span-2 mobile:row-start-2 mobile:justify-self-center">
      <ActionButton
        icon={expandAll ? 'expandAll' : 'collapseAll'}
        label={collapse}
        title={withKey(collapse, keys, 'toggleAllCollapsed')}
        layout="iconOnMedium"
        disabled={!expandAll && !collapseAll}
        onClick={() => {
          saveEditing()
          store.setAllCollapsed(!expandAll)
        }}
      />
      <BarDivider />
      <ActionButton
        icon="note"
        label={note}
        title={withKey(note, keys, hiding ? 'hideAllNotes' : 'showAllNotes')}
        layout="iconOnMedium"
        disabled={!showAll && !hideAll}
        onClick={() => {
          saveEditing()
          store.setAllNoteShown(!hiding)
        }}
      />
    </Bar>
  )
}

/** 上一步、下一步（編輯中逐步退回輸入的內容，仍在編輯中）與整張心智圖的 Markdown */
function HistoryBar({ store, markdownOpen, onToggleMarkdown }: { store: EditorStore; markdownOpen: boolean; onToggleMarkdown: () => void }) {
  const state = useEditorState(store)
  const keys = useShortcutKeys()
  const available = getAvailableActions(state)
  const editing = state.session !== null
  const move = (direction: 'undo' | 'redo') => () => {
    saveEditing()
    if (editing) moveEditing(direction)
    else store[direction]()
  }
  return (
    <Bar label="上一步、下一步與 Markdown" className="justify-self-end">
      <ActionButton icon="undo" label="上一步" title={withKey('上一步', keys, editing ? 'editUndo' : 'undo')} layout="iconNarrow" disabled={!available.undo} onClick={move('undo')} />
      <ActionButton icon="redo" label="下一步" title={withKey('下一步', keys, editing ? 'editRedo' : 'redo')} layout="iconNarrow" disabled={!available.redo} onClick={move('redo')} />
      <span className="contents mobile:hidden">
        <BarDivider />
      </span>
      <ActionButton
        icon="markdown"
        label="Markdown"
        title={withKey(markdownOpen ? '關閉 Markdown' : '開啟 Markdown', keys, 'toggleMarkdown')}
        layout="iconOnSmall"
        pressed={markdownOpen}
        onClick={onToggleMarkdown}
      />
    </Bar>
  )
}
