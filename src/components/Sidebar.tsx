import { useEffect } from 'react'
import type { ReactNode } from 'react'
import type { EditorStore } from '../store/editorStore'
import { currentCanvas, currentFile } from '../store/editorStore'
import type { FileSession } from '../store/fileSession'
import type { FolderSession } from '../store/folderSession'
import { useEditorState } from '../store/useEditor'
import { addCanvas, deleteCanvas, renameCanvas, switchCanvas } from './canvasActions'
import { commitEditing } from './editorBridge'
import { useFileList } from './files/useFileList'
import { Icon } from './Icon'
import { Logo } from './Logo'
import type { IconName } from './Icon'
import { ItemMenu, type MenuItem } from './ItemMenu'
import { RailPopover } from './RailPopover'
import { useShortcutCommand } from './shortcutCommands'
import { useShortcutKeys, withKey } from './shortcutKeys'
import { rowButton, rowClass } from './ui'

/** 「最近檔案」列出的檔案數 */
const RECENT_COUNT = 5

const actionButton =
  'flex min-h-9 w-full cursor-pointer items-center gap-2.5 rounded-lg border-none bg-transparent px-2.5 text-left font-inherit text-14 text-ink hover:bg-sidebar-hover mobile:min-h-11 mobile:text-15'
const railButton =
  'flex size-9 cursor-pointer items-center justify-center rounded-lg border-none bg-transparent p-0 text-ink-soft hover:bg-sidebar-hover'
const sectionLabel = 'mt-3.5 mb-1 truncate px-2.5 text-12 text-subtle'

interface Props {
  store: EditorStore
  session: FileSession
  folders: FolderSession
  account: string
  collapsed: boolean
  onToggleCollapsed: () => void
  /** 手機抽屜是否開啟 */
  drawerOpen: boolean
  onCloseDrawer: () => void
  onOpenMarkdown: () => void
  onCreateFile: () => Promise<void>
  onImport: () => void
  onOpenAllFiles: () => void
  accountMenu: MenuItem[]
  /** 改變時立即重新讀取最近的檔案 */
  listKey: string
}

/** 左側欄：檔案、畫布與帳號；桌面可收合，手機為抽屜 */
export function Sidebar(props: Props) {
  const { store, session, folders, account, collapsed, onToggleCollapsed, drawerOpen, onCloseDrawer, onOpenMarkdown, onCreateFile, onImport, onOpenAllFiles, accountMenu, listKey } =
    props
  const state = useEditorState(store)
  const file = currentFile(state)
  const canvas = currentCanvas(state)
  const { list } = useFileList(session, folders, `${file.id}:${file.title}:${drawerOpen}:${listKey}`)
  // 清單依更新時間由新到舊
  const recent = (list?.files ?? []).slice(0, RECENT_COUNT)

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
    await action()
    onCloseDrawer()
  }

  /** 頭像：點選開啟帳號選單 */
  const avatar = (
    <ItemMenu
      label={`${account}的帳號選單`}
      items={accountMenu}
      placement="right"
      buttonClassName="flex size-7.5 flex-none cursor-pointer items-center justify-center rounded-full border-none bg-accent p-0 font-inherit text-13 text-white"
      trigger={account.slice(0, 1).toUpperCase()}
    />
  )

  const keys = useShortcutKeys()
  useShortcutCommand('newCanvas', () => void done(() => addCanvas(store))())

  /** 最近的檔案（只用來切換）與「所有檔案」；close 為關閉所在的小視窗 */
  const recentFiles = (close: () => void = () => undefined) => (
    <>
      {recent.map((item) => (
        <div key={item.id} className={rowClass(item.id === file.id)}>
          <button
            type="button"
            className={rowButton}
            onClick={() => {
              close()
              void done(() => {
                if (item.id === file.id) return
                commitEditing()
                return session.open(item.id)
              })()
            }}
          >
            <span className="max-w-full truncate">{item.title}</span>
          </button>
        </div>
      ))}
      <button
        type="button"
        className={actionButton}
        title={withKey('所有檔案', keys, 'allFiles')}
        onClick={() => {
          close()
          onCloseDrawer()
          onOpenAllFiles()
        }}
      >
        <Icon name="folder" size={18} />
        所有檔案
      </button>
    </>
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
        {rail('plus', '新增檔案', () => void done(onCreateFile)(), withKey('新增檔案', keys, 'newFile'))}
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
              {recentFiles(close)}
            </>
          )}
        </RailPopover>
        <span className="mt-auto">{avatar}</span>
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
        <button type="button" className={actionButton} onClick={() => void done(onCreateFile)()}>
          <Icon name="plus" size={18} />
          新增檔案
        </button>
        <button type="button" className={actionButton} onClick={onImport}>
          <Icon name="importFile" size={18} />
          匯入檔案
        </button>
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
          {section('最近檔案', recentFiles())}
        </div>
        <div className="flex flex-none items-center gap-2.5 border-t border-t-line-soft pt-2 pl-1.5">
          {avatar}
          <span className="min-w-0 flex-1 truncate text-14">{account}</span>
          <ItemMenu label="帳號選單" items={accountMenu} />
        </div>
      </nav>
    </>
  )
}
