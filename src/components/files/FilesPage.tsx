import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { arrangeFiles, isFiltering, onlyCurrentFolder, revealFolders } from '../../core/fileList'
import type { FileSelection } from '../../core/fileSelection'
import { keepExisting, toggleFile, toggleFolder } from '../../core/fileSelection'
import type { Folder } from '../../core/model'
import type { ShortcutAction } from '../../core/shortcuts'
import type { FileSummary } from '../../storage/storage'
import type { FileSession } from '../../store/fileSession'
import type { FolderSession } from '../../store/folderSession'
import { Icon } from '../Icon'
import type { AccountAction } from '../main/MainMenu'
import { ActionButton } from '../page/ActionButton'
import { ConfirmDialog } from '../page/ConfirmDialog'
import { FullPage } from '../page/FullPage'
import { Popover } from '../page/Popover'
import { PopoverItem } from '../page/PopoverItem'
import { VersionInfo } from '../page/VersionInfo'
import { useShortcutKeys, withKey } from '../shortcutKeys'
import { showToast } from '../toast'
import { FileRows } from './FileRows'
import { exportFileJson, exportFileMarkdown, exportFolderMarkdown, exportFolderZip } from './fileTransfer'
import { FilterPanel } from './FilterPanel'
import type { SelectionActions } from './SelectionBar'
import { SelectionBar } from './SelectionBar'
import { useFileList } from './useFileList'
import type { FilesView } from './useFilesView'

/** 這一頁有作用的快捷鍵 */
const SHORTCUTS: readonly ShortcutAction[] = ['newFile', 'importFile', 'fileFilter', 'currentFolderOnly']

interface Props {
  session: FileSession
  folders: FolderSession
  view: FilesView
  /** 清單需要立即重新讀取時改變（例如匯入資料夾後） */
  listKey: string
  /** 回到畫布；沒有開啟中的檔案時省略，左上角改為齒輪 */
  onBack?: () => void
  onOpenFile: (id: string) => void
  onCreateFile: () => void
  onImport: () => void
  /** 齒輪的選單 */
  accountMenu: AccountAction[]
  /** 開啟時直接修改名稱的檔案 */
  initialRenaming?: string | null
}

type Deleting = { kind: 'file'; file: FileSummary } | { kind: 'folder'; folder: Folder; count: number }

/** 「所有檔案」整頁：開啟、整理、匯入與匯出檔案 */
export function FilesPage({ session, folders: folderSession, view, listKey, onBack, onOpenFile, onCreateFile, onImport, accountMenu, initialRenaming = null }: Props) {
  const { list, refresh } = useFileList(session, folderSession, listKey)
  const [checked, setChecked] = useState<FileSelection | null>(null)
  const [renaming, setRenaming] = useState<string | null>(initialRenaming)
  const [preview, setPreview] = useState<{ id: string; color: string | undefined } | null>(null)
  const [deleting, setDeleting] = useState<Deleting | null>(null)
  const filterButton = useRef<HTMLButtonElement>(null)
  const rows = useRef<HTMLDivElement>(null)
  const keys = useShortcutKeys()

  const { files, folders } = list ?? { files: [], folders: [] }
  const empty = list !== null && files.length === 0 && folders.length === 0
  const filtering = isFiltering(view.filter)
  // 沒有開啟中的檔案時沒有「目前資料夾」，全部列出
  const currentOnly = view.currentOnly && onBack !== undefined
  const forceOpen = filtering || currentOnly
  const scoped = currentOnly ? onlyCurrentFolder(files, folders, session.openFileId()) : { files, folders }
  const arranged = revealFolders(arrangeFiles(scoped.files, scoped.folders, view.sort, view.filter), files, folders, view.sort, view.revealed)
  const selection = keepExisting(checked, files, folders)

  /** 執行後重新讀取清單；失敗時以提示訊息說明 */
  const run = (action: () => Promise<unknown>, failure = '操作失敗，請再試一次。') =>
    void action()
      .catch(() => showToast(failure))
      .then(refresh)
  const exporting = (action: Promise<void>) => void action.catch(() => showToast('匯出失敗，請再試一次。'))

  const createFolder = () =>
    run(async () => {
      const folder = await folderSession.create()
      view.reveal(folder.id)
      await refresh()
      setRenaming(folder.id)
    })

  const rename = (id: string, name: string | null) => {
    setRenaming(null)
    if (name === null) return
    run(() => (folders.some((folder) => folder.id === id) ? folderSession.rename(id, name) : session.rename(id, name)))
  }

  const { scrollTo, scrolled } = view
  // 清單重新讀取、出現該資料夾後才捲動
  useEffect(() => {
    const row = scrollTo && rows.current?.querySelector(`[data-folder-id="${scrollTo}"]`)
    if (!row) return
    row.scrollIntoView({ block: 'nearest' })
    scrolled()
  })

  const actions: SelectionActions = {
    rename: (id) => {
      // 檔案在收合的資料夾裡時先展開，才看得到輸入框
      const folderId = files.find((file) => file.id === id)?.folderId
      if (folderId && !forceOpen) view.expand(folderId)
      setRenaming(id)
    },
    setFilePinned: (file, pinned) => run(() => folderSession.setFilePinned(file.id, pinned)),
    setFolderPinned: (folder, pinned) => run(() => folderSession.setPinned(folder.id, pinned)),
    move: (ids, folderId) => {
      setChecked(null)
      run(() => folderSession.moveFiles([...ids], folderId))
    },
    previewColor: (folder, color) => setPreview({ id: folder.id, color }),
    setColor: (folder, color) => {
      setPreview({ id: folder.id, color })
      run(() => folderSession.setColor(folder.id, color).finally(() => refresh().then(() => setPreview(null))))
    },
    exportFile: (file, format) => exporting(format === 'json' ? exportFileJson(session, file.id) : exportFileMarkdown(session, file.id)),
    exportFolder: (folder, format) => exporting(format === 'zip' ? exportFolderZip(session, folder) : exportFolderMarkdown(session, folder)),
    removeFile: (file) => setDeleting({ kind: 'file', file }),
    removeFolder: (folder) => setDeleting({ kind: 'folder', folder, count: files.filter((file) => file.folderId === folder.id).length }),
  }

  const remove = (action: () => Promise<void>) => {
    setDeleting(null)
    setChecked(null)
    run(action)
  }

  const createFolderButton = <ActionButton icon="folderAdd" label="新增資料夾" layout="stack" onClick={createFolder} />
  const createButtons = (
    <>
      <ActionButton icon="plus" label="新增檔案" title={withKey('新增檔案', keys, 'newFile')} layout="stack" onClick={onCreateFile} />
      {createFolderButton}
      <ActionButton icon="importFile" label="匯入檔案" title={withKey('匯入檔案', keys, 'importFile')} layout="stack" onClick={onImport} />
    </>
  )

  const header = empty ? (
    <ActionButton icon="folderAdd" label="新增資料夾" onClick={createFolder} />
  ) : (
    <>
      <ActionButton
        ref={filterButton}
        icon="filter"
        label="篩選與排序"
        title={withKey('篩選與排序', keys, 'fileFilter')}
        layout="iconOnMobile"
        active={filtering}
        dot={filtering}
        expanded={view.filterOpen}
        onClick={() => view.setFilterOpen(true)}
      />
      <ActionButton
        icon="folderScope"
        label="只顯示目前資料夾"
        title={withKey('只顯示目前資料夾', keys, 'currentFolderOnly')}
        layout="iconOnMobile"
        pressed={currentOnly}
        disabled={onBack === undefined}
        onClick={() => view.setCurrentOnly(!view.currentOnly)}
      />
      <span className="mx-1 h-6 w-px flex-none bg-line mobile:hidden" />
      <span className="flex items-center gap-1 mobile:hidden">{createButtons}</span>
    </>
  )

  return (
    <FullPage title="所有檔案" onBack={onBack} leading={<AccountButton items={accountMenu} />} actions={header} shortcuts={SHORTCUTS}>
      {list === null ? (
        <p className="m-auto text-subtle">載入中…</p>
      ) : empty ? (
        <EmptyState onCreate={onCreateFile} onImport={onImport} />
      ) : (
        <>
          <div ref={rows} className="min-h-0 flex-1 overflow-y-auto">
            <div className={`mx-auto mt-4.5 box-border w-215 max-w-[calc(100%_-_--spacing(6))] rounded-xl border border-line bg-white p-2 mobile:mt-3 ${selection ? 'mb-24 mobile:mb-34' : 'mb-4.5 mobile:mb-24'}`}>
              {filtering && arranged.folders.length === 0 && arranged.files.length === 0 && (
                <p className="m-0 px-3 py-2.5 text-subtle">沒有符合的檔案</p>
              )}
              <FileRows
                arranged={arranged}
                isOpen={(id) => forceOpen || view.expanded.has(id)}
                forceOpen={forceOpen}
                folderIds={new Set(folders.map((folder) => folder.id))}
                selection={selection}
                renaming={renaming}
                preview={preview}
                onOpenFile={onOpenFile}
                onToggleFolder={view.toggleFolder}
                onSelectFile={(id) => setChecked(toggleFile(selection, id))}
                onSelectFolder={(id) => setChecked(toggleFolder(selection, id))}
                onRename={rename}
                onDropFile={(id, folderId) => run(() => folderSession.moveFiles([id], folderId))}
              />
            </div>
          </div>
          {selection ? (
            <SelectionBar
              key={selection.kind}
              selection={selection}
              files={files}
              folders={arrangeFiles([], folders).folders.map((group) => group.folder)}
              actions={actions}
              onClear={() => setChecked(null)}
            />
          ) : (
            <div className="absolute inset-x-3 bottom-4.5 z-5 hidden rounded-xl border border-line bg-white p-1 shadow-panel mobile:flex">{createButtons}</div>
          )}
        </>
      )}
      {view.filterOpen && !empty && list !== null && (
        <FilterPanel
          anchor={filterButton}
          filter={view.filter}
          sort={view.sort}
          onFilter={view.setFilter}
          onSort={view.setSort}
          onClose={() => view.setFilterOpen(false)}
        />
      )}
      {deleting?.kind === 'file' && (
        <ConfirmDialog
          title={`刪除「${deleting.file.title}」？`}
          message="刪除後無法復原。"
          actions={[{ label: '刪除', danger: true, run: () => remove(() => session.remove(deleting.file.id)) }]}
          onCancel={() => setDeleting(null)}
        />
      )}
      {deleting?.kind === 'folder' && (
        <ConfirmDialog
          title={`刪除資料夾「${deleting.folder.name}」？`}
          message={`資料夾中有 ${deleting.count} 個檔案。「全部刪除」會一併刪除這些檔案，無法復原；「只刪除資料夾」會保留檔案，改為不放資料夾。`}
          actions={[
            { label: '只刪除資料夾', run: () => remove(() => folderSession.remove(deleting.folder.id, false)) },
            { label: '全部刪除', danger: true, run: () => remove(() => folderSession.remove(deleting.folder.id, true)) },
          ]}
          onCancel={() => setDeleting(null)}
        />
      )}
    </FullPage>
  )
}

/** 沒有開啟中的檔案時，左上角的齒輪：設定與帳號 */
function AccountButton({ items }: { items: AccountAction[] }) {
  const button = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  const close = () => setOpen(false)
  return (
    <>
      <ActionButton ref={button} icon="gear" label="設定與帳號" layout="icon" expanded={open} onClick={() => setOpen(true)} />
      {open && (
        <Popover label="設定與帳號" anchor={button} placement="below" onClose={close} className="w-50" list>
          {items.map(({ label, run }) => (
            <PopoverItem
              key={label}
              label={label}
              onClick={() => {
                close()
                run()
              }}
            />
          ))}
          <VersionInfo />
        </Popover>
      )}
    </>
  )
}

/** 沒有任何檔案與資料夾 */
function EmptyState({ onCreate, onImport }: { onCreate: () => void; onImport: () => void }) {
  const button = 'flex h-11 cursor-pointer items-center gap-1.75 rounded-lg border px-4.5 font-family-inherit text-14'
  const item = (className: string, icon: ReactNode, label: string, onClick: () => void) => (
    <button type="button" className={`${button} ${className}`} onClick={onClick}>
      {icon}
      {label}
    </button>
  )
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-5 pb-15">
      <span className="text-18 font-semibold">還沒有檔案</span>
      <div className="flex gap-3">
        {item('border-accent bg-accent font-semibold text-white hover:brightness-95', <Icon name="plus" size={18} />, '新增檔案', onCreate)}
        {item('border-line bg-white text-ink hover:bg-hover', <Icon name="importFile" size={18} />, '匯入檔案', onImport)}
      </div>
    </div>
  )
}
