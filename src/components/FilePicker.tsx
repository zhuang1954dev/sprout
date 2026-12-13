import { useEffect, useState } from 'react'
import type { Folder } from '../core/model'
import type { FileSession } from '../store/fileSession'
import type { FolderSession } from '../store/folderSession'
import { createFileSortStorage } from '../storage/fileSort'
import { createFolderExpandedStorage } from '../storage/folderExpanded'
import type { FileSummary } from '../storage/storage'
import { FileList } from './FileList'
import { showToast } from './toast'

interface Props {
  session: FileSession
  folders: FolderSession
  onOpened: () => void
}

const expandedStorage = createFolderExpandedStorage()
const sortStorage = createFileSortStorage()

/** 進入工作區時選擇要開啟的檔案 */
export function FilePicker({ session, folders: folderSession, onOpened }: Props) {
  const [list, setList] = useState<{ files: FileSummary[]; folders: Folder[] } | null>(null)
  const [busy, setBusy] = useState(false)
  const [expanded, setExpanded] = useState(() => expandedStorage.get())

  useEffect(() => {
    let active = true
    void Promise.all([session.list(), folderSession.list()]).then(([files, folders]) => active && setList({ files, folders }))
    return () => {
      active = false
    }
  }, [session, folderSession])

  const toggle = (folderId: string) => {
    const next = new Set(expanded)
    if (!next.delete(folderId)) next.add(folderId)
    expandedStorage.set(next)
    setExpanded(next)
  }

  const run = async (action: () => Promise<void>) => {
    if (busy) return
    setBusy(true)
    try {
      await action()
      onOpened()
    } catch {
      setBusy(false)
      showToast('開啟失敗，請再試一次。')
    }
  }

  return (
    <div className="mx-auto flex h-full w-full max-w-120 flex-col text-ink-soft">
      <div className="flex items-center gap-2 border-b border-b-line-soft px-4 py-3">
        <span className="flex-1 text-18 font-semibold">選擇檔案</span>
        <button
          type="button"
          className="min-h-11 rounded-md border px-4 py-0 cursor-pointer border-line bg-white font-inherit font-size-inherit text-inherit"
          disabled={busy}
          onClick={() => void run(session.create)}
        >
          新增
        </button>
      </div>
      {list === null ? (
        <p className="mx-4 my-6 text-center text-subtle">載入中…</p>
      ) : list.files.length === 0 ? (
        <p className="mx-4 my-6 text-center text-subtle">還沒有檔案，按「新增」建立</p>
      ) : (
        <nav className="flex flex-1 flex-col overflow-y-auto px-2 py-2" aria-label="檔案">
          <FileList
            files={list.files}
            folders={list.folders}
            currentId=""
            expanded={expanded}
            onToggle={toggle}
            onOpen={(id) => !busy && void run(() => session.open(id))}
            sort={sortStorage.get()}
          />
        </nav>
      )}
    </div>
  )
}
