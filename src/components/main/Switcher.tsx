import { useState } from 'react'
import type { ReactNode, RefObject } from 'react'
import type { EditorStore } from '../../store/editorStore'
import { currentCanvas, currentFile } from '../../store/editorStore'
import type { FileSession } from '../../store/fileSession'
import type { FolderSession } from '../../store/folderSession'
import { useEditorState } from '../../store/useEditor'
import { addCanvas, deleteCanvas, renameCanvas, switchCanvas } from '../canvasActions'
import { NameField } from '../files/NameField'
import { useFileList } from '../files/useFileList'
import { Icon } from '../Icon'
import type { IconName } from '../Icon'
import { ConfirmDialog } from '../page/ConfirmDialog'
import { useShortcutKeys, withKey } from '../shortcutKeys'
import { DropMenu } from './DropMenu'

/** 「最近的檔案」列出的檔案數 */
const RECENT_COUNT = 5

interface Props {
  store: EditorStore
  session: FileSession
  folders: FolderSession
  anchor: RefObject<HTMLElement | null>
  onOpenFile: (id: string) => void
  /** 改完畫布名稱，清單仍開著 */
  onRenamed: () => void
  onClose: () => void
}

const smallButton =
  'flex size-8 flex-none cursor-pointer items-center justify-center rounded-lg border-none bg-transparent p-0 text-inherit hover:enabled:bg-hover disabled:cursor-default disabled:text-faint mobile:size-10'

function SmallButton({ icon, label, title = label, disabled, onClick }: { icon: IconName; label: string; title?: string; disabled?: boolean; onClick: () => void }) {
  return (
    <button type="button" aria-label={label} title={title} disabled={disabled} className={smallButton} onClick={onClick}>
      <Icon name={icon} size={17} />
    </button>
  )
}

/** 清單的一列：點名稱切換；children 為右邊的按鈕，renaming 時取代名稱 */
function Row({ icon, name, current, renaming, onSelect, children }: { icon: IconName; name: string; current: boolean; renaming?: ReactNode; onSelect: () => void; children?: ReactNode }) {
  const label = (
    <>
      <span className="flex flex-none">
        <Icon name={icon} size={18} />
      </span>
      {renaming ?? <span className="min-w-0 flex-1 truncate">{name}</span>}
    </>
  )
  const inner = 'flex min-h-9.5 min-w-0 flex-1 items-center gap-2.75 pl-3 font-family-inherit text-14 mobile:min-h-11'
  return (
    <li className={`flex items-center rounded-lg pr-1 ${current ? 'bg-accent-soft font-semibold text-accent-strong' : 'text-ink hover:bg-hover'}`}>
      {renaming ? (
        <div className={inner}>{label}</div>
      ) : (
        <button type="button" aria-current={current || undefined} className={`${inner} cursor-pointer border-none bg-transparent pr-0 text-left font-[inherit] text-inherit`} onClick={onSelect}>
          {label}
        </button>
      )}
      {children}
    </li>
  )
}

/** 按名稱旁的箭頭展開：切換最近的檔案，切換、新增、改名與刪除畫布 */
export function Switcher({ store, session, folders, anchor, onOpenFile, onRenamed, onClose }: Props) {
  const state = useEditorState(store)
  const file = currentFile(state)
  const canvas = currentCanvas(state)
  const keys = useShortcutKeys()
  const { list } = useFileList(session, folders, `${file.id}:${file.title}`)
  // 清單依更新時間由新到舊
  const recent = (list?.files ?? []).slice(0, RECENT_COUNT)
  const [renaming, setRenaming] = useState<string | null>(null)
  const [deleting, setDeleting] = useState<string | null>(null)
  const target = file.canvases.find((item) => item.id === deleting)

  return (
    <>
      <DropMenu label="檔案與畫布" anchor={anchor} onClose={onClose} className="w-125 mobile:right-3 mobile:w-auto">
        {/* 手機畫布在上、檔案在下；以 order 調整順序，打開時從最上面開始 */}
        <div className="flex min-h-0 mobile:flex-col mobile:overflow-y-auto">
          <section aria-label="最近的檔案" className="min-h-0 min-w-0 flex-1 overflow-y-auto border-r border-r-line p-2 mobile:order-last mobile:flex-none mobile:overflow-visible mobile:border-r-0 mobile:pt-0">
            <h2 className="m-0 flex h-9 items-center px-3 text-12 font-normal text-subtle mobile:border-t mobile:border-t-line">最近的檔案</h2>
            <ul className="m-0 list-none p-0">
              {recent.map((item) => (
                <Row
                  key={item.id}
                  icon="file"
                  name={item.title}
                  current={item.id === file.id}
                  onSelect={() => {
                    onClose()
                    if (item.id !== file.id) onOpenFile(item.id)
                  }}
                />
              ))}
            </ul>
          </section>
          <section aria-label={`${file.title}的畫布`} className="min-h-0 min-w-0 flex-1 overflow-y-auto p-2 mobile:flex-none mobile:overflow-visible">
            <div className="flex h-9 items-center pr-1 pl-3 text-12 text-subtle">
              <h2 className="m-0 min-w-0 flex-1 truncate text-12 font-normal">{file.title}的畫布</h2>
              <SmallButton
                icon="plus"
                label="新增畫布"
                title={withKey('新增畫布', keys, 'newCanvas')}
                onClick={() => {
                  onClose()
                  addCanvas(store)
                }}
              />
            </div>
            <ul className="m-0 list-none p-0">
              {file.canvases.map((item) => (
                <Row
                  key={item.id}
                  icon="map"
                  name={item.title}
                  current={item.id === canvas.id}
                  renaming={
                    renaming === item.id ? (
                      <NameField
                        label="畫布名稱"
                        name={item.title}
                        className="h-8 flex-1"
                        onDone={(title) => {
                          setRenaming(null)
                          if (title) renameCanvas(store, item.id, title)
                          onRenamed()
                        }}
                      />
                    ) : undefined
                  }
                  onSelect={() => {
                    onClose()
                    switchCanvas(store, item.id)
                  }}
                >
                  {renaming === item.id ? (
                    <span data-finish-rename className="flex">
                      <SmallButton icon="check" label="完成" onClick={() => (document.activeElement as HTMLElement | null)?.blur()} />
                    </span>
                  ) : (
                    <>
                      <SmallButton icon="rename" label={`重新命名「${item.title}」`} title="重新命名" onClick={() => setRenaming(item.id)} />
                      <SmallButton
                        icon="delete"
                        label={`刪除「${item.title}」`}
                        title={file.canvases.length <= 1 ? '至少要有一個畫布' : '刪除'}
                        disabled={file.canvases.length <= 1}
                        onClick={() => setDeleting(item.id)}
                      />
                    </>
                  )}
                </Row>
              ))}
            </ul>
          </section>
        </div>
      </DropMenu>
      {target && (
        <div className="relative z-32">
          <ConfirmDialog
            title={`刪除畫布「${target.title}」？`}
            message="可以按「上一步」救回。"
            actions={[
              {
                label: '刪除',
                danger: true,
                run: () => {
                  setDeleting(null)
                  deleteCanvas(store, target.id)
                },
              },
            ]}
            onCancel={() => setDeleting(null)}
          />
        </div>
      )}
    </>
  )
}
