import { useCallback, useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { arrangeFiles } from '../core/fileList'
import { createId } from '../core/id'
import { fileWithinLimit, NODE_LIMIT_TEXT } from '../core/nodeLimit'
import { formatVersion } from '../core/version'
import type { EditorStore } from '../store/editorStore'
import { currentCanvas, currentFile } from '../store/editorStore'
import type { FileSession } from '../store/fileSession'
import type { FolderSession } from '../store/folderSession'
import { useEditorState } from '../store/useEditor'
import type { Folder, MindFile } from '../core/model'
import type { FileSummary } from '../storage/storage'
import { createFolderExpandedStorage } from '../storage/folderExpanded'
import { createFileSortStorage } from '../storage/fileSort'
import { createCurrentFolderOnlyStorage } from '../storage/currentFolderOnly'
import { isFiltering, NO_FILTER } from '../core/fileList'
import type { FileFilter, FileSort } from '../core/fileList'
import { downloadBlob } from '../export/download'
import { exportFileName } from '../export/fileName'
import { buildFolderMarkdownEntries, buildFolderZipEntries, parseFolderZip } from '../export/folderZip'
import { buildExport, dataUrlToBlob, parseExport, prepareImport } from '../export/jsonFile'
import { createZip, readZip } from '../export/zip'
import { addCanvas, deleteCanvas, renameCanvas, switchCanvas } from './canvasActions'
import { commitEditing } from './editorBridge'
import { FileList } from './FileList'
import { FileFilterDialog } from './FileListControls'
import { DeleteFolderDialog, FolderColorDialog, MoveToFolderDialog } from './FolderDialogs'
import { Icon } from './Icon'
import { Logo } from './Logo'
import type { IconName } from './Icon'
import { ItemMenu, type MenuItem } from './ItemMenu'
import { RailPopover } from './RailPopover'
import { useShortcutCommand } from './shortcutCommands'
import { useShortcutKeys, withKey } from './shortcutKeys'
import { useNoteTypeStore } from './noteTypeContext'
import { showToast } from './toast'
import { panelButton, rowButton, rowClass } from './ui'

/** 背景同步可能新增或刪除其他檔案，側欄開著時定期重新讀取清單 */
const LIST_REFRESH_INTERVAL = 10_000

const VERSION = formatVersion(__COMMIT__, new Date(__BUILD_TIME__))

const expandedStorage = createFolderExpandedStorage()
const sortStorage = createFileSortStorage()
const currentOnlyStorage = createCurrentFolderOnlyStorage()
const actionButton =
  'flex min-h-9 w-full cursor-pointer items-center gap-2.5 rounded-lg border-none bg-transparent px-2.5 text-left font-inherit text-14 text-ink hover:bg-sidebar-hover mobile:min-h-11 mobile:text-15'
const railButton =
  'flex size-9 cursor-pointer items-center justify-center rounded-lg border-none bg-transparent p-0 text-ink-soft hover:bg-sidebar-hover'
/** 「最近檔案」標題旁的圖示按鈕 */
const headerIcon =
  'flex size-7 cursor-pointer items-center justify-center rounded-md border-none bg-transparent p-0 text-icon hover:bg-sidebar-hover aria-pressed:bg-accent-soft aria-pressed:text-accent mobile:size-9'
const sectionLabel = 'mt-3.5 mb-1 truncate px-2.5 text-12 text-subtle'

interface Props {
  store: EditorStore
  session: FileSession
  folders: FolderSession
  account: string
  collapsed: boolean
  onToggleCollapsed: () => void
  /** 展開側欄（桌面）或開啟側欄（手機），讓快捷鍵的結果看得到 */
  onReveal: () => void
  /** 手機抽屜是否開啟 */
  drawerOpen: boolean
  onCloseDrawer: () => void
  onOpenMarkdown: () => void
  onOpenSettings: () => void
  /** 帳號選單「設定」之後的項目：登入時為切換帳號、登出，免登入時為使用 Google 登入 */
  accountActions: MenuItem[]
}

/** 左側欄：檔案、畫布與帳號；桌面可收合，手機為抽屜 */
export function Sidebar(props: Props) {
  const { store, session, folders: folderSession, account, collapsed, onToggleCollapsed, onReveal, drawerOpen, onCloseDrawer, onOpenMarkdown, onOpenSettings, accountActions } =
    props
  const noteTypeStore = useNoteTypeStore()
  /** 匯入時保留的備註類型：帳號類型清單中的類型 */
  const noteTypeIds = () => new Set(noteTypeStore.getState().types.map((type) => type.id))
  const state = useEditorState(store)
  const file = currentFile(state)
  const canvas = currentCanvas(state)
  const [files, setFiles] = useState<FileSummary[]>([])
  const [folders, setFolders] = useState<Folder[]>([])
  const [expanded, setExpanded] = useState(() => expandedStorage.get())
  const [sort, setSortState] = useState<FileSort>(() => sortStorage.get())
  const [filter, setFilter] = useState<FileFilter>(NO_FILTER)
  const [filterOpen, setFilterOpen] = useState(false)
  const filtering = isFiltering(filter)
  const [currentOnly, setCurrentOnly] = useState(() => currentOnlyStorage.get())
  const toggleCurrentOnly = () => {
    currentOnlyStorage.set(!currentOnly)
    setCurrentOnly(!currentOnly)
  }
  const setSort = (next: FileSort) => {
    sortStorage.set(next)
    setSortState(next)
  }
  const [colorFor, setColorFor] = useState<Folder | null>(null)
  const [preview, setPreview] = useState<{ id: string; color: string | undefined } | undefined>()
  const [deleting, setDeleting] = useState<{ folder: Folder; count: number } | null>(null)
  /** 選取模式中勾選的檔案；null 為不在選取模式 */
  const [selected, setSelected] = useState<Set<string> | null>(null)
  /** 要移到資料夾的檔案；只有一個時記下它目前的資料夾 */
  const [moving, setMoving] = useState<{ ids: string[]; current?: string | null } | null>(null)
  const importInput = useRef<HTMLInputElement>(null)

  const refresh = useCallback(async () => {
    await session.flush()
    const [list, folderList] = await Promise.all([session.list(), folderSession.list()])
    setFiles(list)
    setFolders(folderList)
  }, [session, folderSession])

  useEffect(() => {
    let active = true
    const load = () =>
      void session
        .flush()
        .then(() => Promise.all([session.list(), folderSession.list()]))
        .then(([list, folderList]) => {
          if (!active) return
          setFiles(list)
          setFolders(folderList)
        })
    load()
    const timer = setInterval(load, LIST_REFRESH_INTERVAL)
    return () => {
      active = false
      clearInterval(timer)
    }
  }, [session, folderSession, file.id, file.title, drawerOpen])

  useEffect(() => {
    if (!drawerOpen) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      e.stopImmediatePropagation()
      onCloseDrawer()
    }
    window.addEventListener('keydown', onKeyDown, true)
    return () => window.removeEventListener('keydown', onKeyDown, true)
  }, [drawerOpen, onCloseDrawer])

  /** 操作完成後關閉手機抽屜 */
  const done = (action: () => unknown) => async () => {
    commitEditing()
    await action()
    onCloseDrawer()
  }

  const exportJson = async (id: string) => {
    commitEditing()
    if (id !== file.id) await session.open(id)
    try {
      const current = currentFile(store.getState())
      const data = await buildExport(current, session.loadImage)
      downloadBlob(exportFileName(current.title, 'json'), new Blob([JSON.stringify(data)], { type: 'application/json' }))
    } catch {
      showToast('匯出失敗，請再試一次。')
    }
  }

  /** 下載資料夾 zip：markdown 為 true 時每個檔案一個子資料夾的 Markdown，否則每個檔案一個 JSON */
  const exportFolderZip = async (folder: Folder, markdown: boolean) => {
    commitEditing()
    try {
      const members = (await session.list()).filter((item) => item.folderId === folder.id)
      const contents: MindFile[] = []
      for (const item of members) {
        const content = await session.read(item.id)
        if (content) contents.push(content)
      }
      const entries = markdown
        ? await buildFolderMarkdownEntries(contents, session.loadImage)
        : await buildFolderZipEntries(folder, contents, session.loadImage)
      downloadBlob(exportFileName(folder.name, 'zip'), new Blob([createZip(entries)], { type: 'application/zip' }))
    } catch {
      showToast('匯出失敗，請再試一次。')
    }
  }

  const importFolderZip = async (picked: File) => {
    const entries = await readZip(new Uint8Array(await picked.arrayBuffer()))
    const parsed = entries ? parseFolderZip(entries) : ({ ok: false, reason: 'format' } as const)
    if (!parsed.ok) {
      showToast(parsed.reason === 'limit' ? `無法匯入：${NODE_LIMIT_TEXT}` : '無法匯入：檔案格式不正確')
      return
    }
    try {
      const { name, color, files: exported } = parsed.folder
      const folder = await folderSession.importFolder(
        name,
        color,
        exported.map((data) => {
          const { file: imported, assets } = prepareImport(data, createId, Date.now(), noteTypeIds())
          return {
            file: imported,
            pinned: data.file.pinned === true,
            assets: assets.map(({ id, dataUrl }) => ({ id, blob: dataUrlToBlob(dataUrl) })),
          }
        }),
      )
      const next = new Set(expanded).add(folder.id)
      expandedStorage.set(next)
      setExpanded(next)
      await refresh()
    } catch {
      showToast('匯入失敗，請再試一次。')
    }
  }

  const importJson = async (picked: File | undefined) => {
    if (!picked) return
    if (/\.zip$/i.test(picked.name) || picked.type === 'application/zip') {
      await importFolderZip(picked)
      return
    }
    const data = parseExport(await picked.text())
    if (!data) {
      showToast('無法匯入：檔案格式不正確')
      return
    }
    if (!fileWithinLimit(data.file)) {
      showToast(`無法匯入：${NODE_LIMIT_TEXT}`)
      return
    }
    try {
      const { file: imported, assets } = prepareImport(data, createId, Date.now(), noteTypeIds())
      await session.importFile(
        imported,
        assets.map(({ id, dataUrl }) => ({ id, blob: dataUrlToBlob(dataUrl) })),
      )
      onCloseDrawer()
    } catch {
      showToast('匯入失敗，請再試一次。')
    }
  }

  const renameFile = async (item: FileSummary) => {
    commitEditing()
    const title = window.prompt('檔案名稱', item.title)?.trim()
    if (!title) return
    await session.rename(item.id, title)
    await refresh()
  }

  const removeFile = async (item: FileSummary) => {
    commitEditing()
    if (!window.confirm(`刪除「${item.title}」？刪除後無法復原。`)) return
    await session.remove(item.id)
    await refresh()
  }

  const toggleFolder = (id: string) => {
    const next = new Set(expanded)
    if (next.has(id)) next.delete(id)
    else next.add(id)
    expandedStorage.set(next)
    setExpanded(next)
  }

  const createFolder = async () => {
    commitEditing()
    await folderSession.create()
    await refresh()
  }

  const renameFolder = async (folder: Folder) => {
    commitEditing()
    const name = window.prompt('資料夾名稱', folder.name)?.trim()
    if (!name) return
    await folderSession.rename(folder.id, name)
    await refresh()
  }

  const run = (action: () => Promise<void>) => () =>
    void (async () => {
      commitEditing()
      await action()
      await refresh()
    })()

  const folderIds = new Set(folders.map((folder) => folder.id))
  const toggleSelect = (id: string) => {
    const next = new Set(selected)
    if (next.has(id)) next.delete(id)
    else next.add(id)
    setSelected(next)
  }

  const moveFiles = async (folderId: string | undefined) => {
    if (!moving) return
    const { ids } = moving
    setMoving(null)
    commitEditing()
    await folderSession.moveFiles(ids, folderId)
    if (selected) setSelected(null)
    await refresh()
  }

  const moveDropped = async (id: string, folderId: string | undefined) => {
    commitEditing()
    await folderSession.moveFiles([id], folderId)
    await refresh()
  }

  const fileMenu = (item: FileSummary) => [
    { label: '重新命名', run: () => void renameFile(item) },
    {
      label: '移到資料夾',
      run: () =>
        setMoving({ ids: [item.id], current: item.folderId !== undefined && folderIds.has(item.folderId) ? item.folderId : null }),
    },
    {
      label: item.pinned ? '取消釘選' : '釘選',
      run: run(() => folderSession.setFilePinned(item.id, !item.pinned)),
    },
    { label: '匯出 JSON', run: () => void exportJson(item.id) },
    { label: '刪除', danger: true, run: () => void removeFile(item) },
  ]

  const folderMenu = (folder: Folder, count: number) => [
    { label: '重新命名', run: () => void renameFolder(folder) },
    { label: '顏色', run: () => setColorFor(folder) },
    { label: folder.pinned ? '取消釘選' : '釘選', run: run(() => folderSession.setPinned(folder.id, !folder.pinned)) },
    { label: '匯出 zip', run: () => void exportFolderZip(folder, false) },
    { label: '匯出 Markdown zip', run: () => void exportFolderZip(folder, true) },
    { label: '刪除', danger: true, run: () => setDeleting({ folder, count }) },
  ]

  const accountMenu = [
    {
      label: '設定',
      run: () => {
        onCloseDrawer()
        onOpenSettings()
      },
    },
    ...accountActions,
  ]

  /** 頭像：點選開啟帳號選單 */
  const avatar = (
    <ItemMenu
      label={`${account}的帳號選單`}
      items={accountMenu}
      footer={VERSION}
      placement="right"
      buttonClassName="flex size-7.5 flex-none cursor-pointer items-center justify-center rounded-full border-none bg-accent p-0 font-inherit text-13 text-white"
      trigger={account.slice(0, 1).toUpperCase()}
    />
  )

  const keys = useShortcutKeys()
  useShortcutCommand('newFile', () => void done(session.create)())
  useShortcutCommand('newCanvas', () => void done(() => addCanvas(store))())
  useShortcutCommand('importFile', () => importInput.current?.click())
  useShortcutCommand('fileFilter', () => setFilterOpen(true))
  useShortcutCommand('currentFolderOnly', () => {
    onReveal()
    toggleCurrentOnly()
  })
  useShortcutCommand('selectMode', () => {
    onReveal()
    setSelected(selected ? null : new Set())
  })

  /** 側欄收合時也保留，讓「匯入檔案」快捷鍵可以開啟選擇檔案 */
  const importField = (
    <input
      ref={importInput}
      type="file"
      accept=".json,application/json,.zip,application/zip"
      hidden
      onChange={(e) => {
        void importJson(e.target.files?.[0])
        e.target.value = ''
      }}
    />
  )

  /** 側欄收合時也顯示，讓「篩選與排序檔案」快捷鍵可以開啟 */
  const filterDialog = filterOpen && (
    <FileFilterDialog filter={filter} sort={sort} onFilter={setFilter} onSort={setSort} onClose={() => setFilterOpen(false)} />
  )

  if (collapsed && !drawerOpen) {
    const rail = (icon: IconName, label: string, run: () => void, title = label) => (
      <button type="button" className={railButton} aria-label={label} title={title} onClick={run}>
        <Icon name={icon} />
      </button>
    )
    return (
      <nav
        aria-label="檔案與畫布"
        className="flex w-14 flex-none flex-col items-center gap-1.5 border-r border-r-line-soft bg-sidebar py-3 mobile:hidden"
      >
        {rail('sidebar', '展開側欄', onToggleCollapsed, withKey('展開側欄', keys, 'toggleSidebar'))}
        {rail('plus', '新增檔案', () => void done(session.create)(), withKey('新增檔案', keys, 'newFile'))}
        <RailPopover icon="canvas" label="畫布" buttonClassName={railButton}>
          {(close) => (
            <>
              <div className="mb-1 truncate px-2.5 text-12 text-subtle">{`畫布・${file.title}`}</div>
              {file.canvases.map((item) => (
                <div key={item.id} className={rowClass(item.id === canvas.id)}>
                  <button
                    type="button"
                    className={rowButton}
                    onClick={() => {
                      close()
                      void done(() => switchCanvas(store, item.id))()
                    }}
                  >
                    <span className="max-w-full truncate">{item.title}</span>
                  </button>
                </div>
              ))}
            </>
          )}
        </RailPopover>
        <RailPopover icon="file" label="檔案" buttonClassName={railButton}>
          {(close) => (
            <>
              <div className="mb-1 truncate px-2.5 text-12 text-subtle">最近檔案</div>
              <FileList
                files={files}
                folders={folders}
                currentId={file.id}
                expanded={expanded}
                onToggle={toggleFolder}
                onOpen={(id) => {
                  close()
                  void done(() => session.open(id))()
                }}
                sort={sort}
                filter={filter}
                currentFolderOnly={currentOnly}
              />
            </>
          )}
        </RailPopover>
        <span className="mt-auto">{avatar}</span>
        {importField}
        {filterDialog}
      </nav>
    )
  }

  const section = (title: string, children: ReactNode) => (
    <>
      <div className={sectionLabel}>{title}</div>
      {children}
    </>
  )

  return (
    <>
      {drawerOpen && <div className="fixed inset-0 z-40 hidden bg-scrim mobile:block" onClick={onCloseDrawer} />}
      <nav
        aria-label="檔案與畫布"
        className={`box-border flex w-65 flex-none flex-col border-r border-r-line-soft bg-sidebar p-2.5 mobile:fixed mobile:top-[var(--app-top,0)] mobile:left-0 mobile:z-41 mobile:h-[var(--app-height,100%)] mobile:w-75 mobile:border-r-0 mobile:p-3 mobile:shadow-panel ${
          drawerOpen ? '' : 'mobile:hidden'
        }`}
      >
        <div className="flex h-10 flex-none items-center justify-between pr-1 pl-2.5">
          <span className="flex items-center gap-1.5 text-16 font-semibold"><Logo />Sprout</span>
          <button type="button" className={`${railButton} mobile:hidden`} aria-label="收合側欄" title={withKey('收合側欄', keys, 'toggleSidebar')} onClick={onToggleCollapsed}>
            <Icon name="sidebar" />
          </button>
        </div>
        <button type="button" className={actionButton} onClick={() => void done(session.create)()}>
          <Icon name="plus" size={18} />
          新增檔案
        </button>
        <button type="button" className={actionButton} onClick={() => importInput.current?.click()}>
          <Icon name="import" size={18} />
          匯入檔案
        </button>
        <button type="button" className={actionButton} onClick={() => void createFolder()}>
          <Icon name="folder" size={18} />
          新增資料夾
        </button>
        {importField}
        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
          {section(
            `畫布・${file.title}`,
            <>
              {file.canvases.map((item) => (
                <div key={item.id} className={rowClass(item.id === canvas.id)}>
                  <button type="button" className={rowButton} onClick={() => void done(() => switchCanvas(store, item.id))()}>
                    <span className="max-w-full truncate">{item.title}</span>
                  </button>
                  <ItemMenu
                    label={`「${item.title}」的更多操作`}
                    items={[
                      { label: '重新命名', run: () => renameCanvas(store, item) },
                      {
                        label: 'Markdown',
                        run: () => {
                          switchCanvas(store, item.id)
                          onCloseDrawer()
                          onOpenMarkdown()
                        },
                      },
                      {
                        label: '刪除',
                        danger: true,
                        disabled: file.canvases.length <= 1,
                        run: () => deleteCanvas(store, item),
                      },
                    ]}
                  />
                </div>
              ))}
              <button type="button" className={`${actionButton} text-subtle`} onClick={() => void done(() => addCanvas(store))()}>
                <Icon name="plus" size={18} />
                新增畫布
              </button>
            </>,
          )}
          <div className="mt-3.5 mb-1 flex items-center gap-1 pr-1 pl-2.5">
            <span className="min-w-0 flex-1 truncate text-12 text-subtle">最近檔案</span>
            <button
              type="button"
              className={`${headerIcon} relative ${filtering ? 'bg-accent-soft! text-accent!' : ''}`}
              aria-label={filtering ? '篩選（套用中）' : '篩選'}
              title={withKey('篩選', keys, 'fileFilter')}
              onClick={() => setFilterOpen(true)}
            >
              <Icon name="filter" size={18} />
              {filtering && <span className="absolute top-1 right-1 size-1.5 rounded-full bg-accent" />}
            </button>
            <button
              type="button"
              aria-pressed={currentOnly}
              aria-label="只顯示目前資料夾"
              title={withKey('只顯示目前資料夾', keys, 'currentFolderOnly')}
              className={headerIcon}
              onClick={toggleCurrentOnly}
            >
              <Icon name="folderScope" size={18} />
            </button>
            <button
              type="button"
              aria-pressed={selected !== null}
              aria-label="選取"
              title={withKey('選取', keys, 'selectMode')}
              className={headerIcon}
              onClick={() => setSelected(selected ? null : new Set())}
            >
              <Icon name="select" size={18} />
            </button>
          </div>
          {selected && (
            <div className="mb-1 flex items-center gap-1.5 px-2.5">
              <span className="min-w-0 flex-1 text-13 text-muted">已選 {selected.size} 個</span>
              <button
                type="button"
                className={panelButton}
                disabled={selected.size === 0}
                onClick={() => setMoving({ ids: [...selected] })}
              >
                移到資料夾
              </button>
            </div>
          )}
          <FileList
            files={files}
            folders={folders}
            currentId={file.id}
            expanded={expanded}
            preview={preview}
            onToggle={toggleFolder}
            onOpen={(id) => void done(() => session.open(id))()}
            fileMenu={fileMenu}
            folderMenu={folderMenu}
            selected={selected ?? undefined}
            onSelect={toggleSelect}
            sort={sort}
            filter={filter}
            currentFolderOnly={currentOnly}
            onDropFile={(id, folderId) => void moveDropped(id, folderId)}
          />
        </div>
        <div className="flex flex-none items-center gap-2.5 border-t border-t-line-soft pt-2 pl-1.5">
          {avatar}
          <span className="min-w-0 flex-1 truncate text-14">{account}</span>
          <ItemMenu label="帳號選單" items={accountMenu} footer={VERSION} />
        </div>
      </nav>
      {colorFor && (
        <FolderColorDialog
          name={colorFor.name}
          color={colorFor.color}
          onPreview={(color) => setPreview({ id: colorFor.id, color })}
          onChange={(color) => {
            setPreview({ id: colorFor.id, color })
            void folderSession.setColor(colorFor.id, color).then(refresh)
          }}
          onClose={() => {
            setColorFor(null)
            setPreview(undefined)
          }}
        />
      )}
      {filterDialog}
      {moving && (
        <MoveToFolderDialog
          count={moving.ids.length}
          folders={arrangeFiles([], folders).folders.map((group) => group.folder)}
          current={moving.current}
          onMove={(folderId) => void moveFiles(folderId)}
          onClose={() => setMoving(null)}
        />
      )}
      {deleting && (
        <DeleteFolderDialog
          name={deleting.folder.name}
          fileCount={deleting.count}
          onDelete={(withFiles) => {
            const { folder } = deleting
            setDeleting(null)
            void folderSession.remove(folder.id, withFiles).then(refresh)
          }}
          onClose={() => setDeleting(null)}
        />
      )}
    </>
  )
}
