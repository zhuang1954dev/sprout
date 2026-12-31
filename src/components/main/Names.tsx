import { useRef, useState } from 'react'
import type { EditorStore } from '../../store/editorStore'
import { currentCanvas, currentFile } from '../../store/editorStore'
import type { FileSession } from '../../store/fileSession'
import type { FolderSession } from '../../store/folderSession'
import { useEditorState } from '../../store/useEditor'
import { addCanvas, renameCanvas } from '../canvasActions'
import { focusEditing, saveEditing } from '../editorBridge'
import { NameField } from '../files/NameField'
import { isMobile } from '../mobile'
import { ActionButton } from '../page/ActionButton'
import { useShortcutCommand } from '../shortcutCommands'
import { useShortcutKeys, withKey } from '../shortcutKeys'
import { showToast } from '../toast'
import { Switcher } from './Switcher'

interface Props {
  store: EditorStore
  session: FileSession
  folders: FolderSession
  onOpenFile: (id: string) => void
  /** 手機沒有顯示檔名，改在「所有檔案」修改 */
  onRenameInFiles: () => void
}

const nameButton =
  'h-7.5 min-w-0 cursor-pointer truncate rounded-lg border-none bg-transparent px-1.75 font-family-inherit text-14 text-ink hover:bg-hover mobile:h-11'

/** 左上角的檔名與畫布名：點名稱直接修改，按箭頭展開檔案與畫布的清單 */
export function Names({ store, session, folders, onOpenFile, onRenameInFiles }: Props) {
  const arrow = useRef<HTMLButtonElement>(null)
  const [renaming, setRenaming] = useState<'file' | 'canvas' | null>(null)
  const [open, setOpen] = useState(false)
  const keys = useShortcutKeys()
  const state = useEditorState(store)
  const file = currentFile(state)
  const canvas = currentCanvas(state)

  const start = (target: 'file' | 'canvas') => {
    saveEditing()
    setRenaming(target)
  }
  /** 編輯中的游標回到編輯區；已經移到其他輸入框時不變 */
  const returnToEditing = () => {
    if (store.getState().session) setTimeout(() => document.activeElement === document.body && focusEditing())
  }
  const done = (rename: (title: string) => void) => (title: string | null) => {
    setRenaming(null)
    if (title) rename(title)
    returnToEditing()
  }
  const closeList = () => {
    setOpen(false)
    returnToEditing()
  }
  useShortcutCommand('newCanvas', () => addCanvas(store))
  useShortcutCommand('openFileList', () => setOpen(true))
  useShortcutCommand('renameCanvas', () => start('canvas'))
  useShortcutCommand('renameFile', () => {
    if (isMobile()) onRenameInFiles()
    else start('file')
  })

  return (
    <>
      {renaming === 'file' ? (
        <NameField
          key={file.id}
          label="檔名"
          name={file.title}
          className="h-7.5 w-45"
          onDone={done((title) => void session.rename(file.id, title).catch(() => showToast('操作失敗，請再試一次。')))}
        />
      ) : (
        <button type="button" className={`${nameButton} mobile:hidden`} title={withKey('修改檔名', keys, 'renameFile')} onClick={() => start('file')}>
          {file.title}
        </button>
      )}
      <span className="flex-none text-subtle mobile:hidden">/</span>
      {renaming === 'canvas' ? (
        <NameField
          key={canvas.id}
          label="畫布名稱"
          name={canvas.title}
          className="h-7.5 w-45 mobile:h-9"
          onDone={done((title) => renameCanvas(store, canvas.id, title))}
        />
      ) : (
        <button type="button" className={nameButton} title={withKey('修改畫布名稱', keys, 'renameCanvas')} onClick={() => start('canvas')}>
          {canvas.title}
        </button>
      )}
      <ActionButton
        ref={arrow}
        icon="chevronDown"
        label="檔案與畫布"
        title={withKey('展開檔案與畫布清單', keys, 'openFileList')}
        layout="iconNarrow"
        active={open}
        expanded={open}
        onClick={() => setOpen(true)}
      />
      {open && <Switcher store={store} session={session} folders={folders} anchor={arrow} onOpenFile={onOpenFile} onRenamed={returnToEditing} onClose={closeList} />}
    </>
  )
}
