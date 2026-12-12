import { useState } from 'react'
import type { DragEvent } from 'react'
import { arrangeFiles, isFiltering, NO_FILTER, onlyCurrentFolder } from '../core/fileList'
import type { FileFilter, FileSort } from '../core/fileList'
import type { Folder } from '../core/model'
import type { FileSummary } from '../storage/storage'
import { TIME_FORMAT } from './fileTime'
import { Icon } from './Icon'
import { ItemMenu } from './ItemMenu'
import type { MenuItem } from './ItemMenu'
import { rowButton, rowClass } from './ui'

interface Props {
  files: FileSummary[]
  folders: Folder[]
  currentId: string
  expanded: ReadonlySet<string>
  /** 調整顏色時的預覽：資料夾 ID → 圖示顏色（undefined 為預設） */
  preview?: { id: string; color: string | undefined }
  onToggle: (folderId: string) => void
  onOpen: (fileId: string) => void
  /** 省略時不顯示「⋯」 */
  fileMenu?: (file: FileSummary) => MenuItem[]
  folderMenu?: (folder: Folder, fileCount: number) => MenuItem[]
  /** 選取模式中勾選的檔案；不在選取模式時省略 */
  selected?: ReadonlySet<string>
  onSelect?: (fileId: string) => void
  sort: FileSort
  filter?: FileFilter
  /** 只顯示目前檔案所在的資料夾（展開）與其中檔案 */
  currentFolderOnly?: boolean
  /** 拖曳檔案放下：folderId 為 undefined 時移出資料夾 */
  onDropFile?: (fileId: string, folderId: string | undefined) => void
}

const DRAG_TYPE = 'application/x-sprout-file'
/** 只有滑鼠等精確指標可以拖曳；觸控不拖曳 */
const canDrag = () => typeof matchMedia === 'function' && matchMedia('(pointer: fine)').matches
/** 拖曳時的放置目標：資料夾 ID，或 '' 表示不放資料夾的檔案區 */
type DropTarget = string

const pinMark = (
  <span className="flex-none text-subtle" title="已釘選" aria-label="已釘選">
    <Icon name="pin" size={14} />
  </span>
)

/** 檔案列表：資料夾在前（可展開收合）、不放資料夾的檔案在後；釘選的排在同一組最前面 */
export function FileList(props: Props) {
  const { files, folders, currentId, expanded, preview, onToggle, onOpen, fileMenu, folderMenu, selected, onSelect, onDropFile, sort, filter = NO_FILTER } =
    props
  const filtering = isFiltering(filter)
  const scoped = props.currentFolderOnly ? onlyCurrentFolder(files, folders, currentId) : { files, folders }
  const arranged = arrangeFiles(scoped.files, scoped.folders, sort, filter)
  const forceOpen = filtering || props.currentFolderOnly === true
  const [dragging, setDragging] = useState<FileSummary | null>(null)
  const [over, setOver] = useState<DropTarget | null>(null)
  const draggable = !selected && onDropFile !== undefined && canDrag()

  /** 放置目標的事件；拖到檔案目前所在的位置時不顯示可放置 */
  const dropZone = (target: DropTarget) => {
    if (!dragging) return {}
    const same = (dragging.folderId !== undefined && folders.some((f) => f.id === dragging.folderId) ? dragging.folderId : '') === target
    return {
      onDragOver: (e: DragEvent) => {
        if (same || !e.dataTransfer.types.includes(DRAG_TYPE)) return
        e.preventDefault()
        e.dataTransfer.dropEffect = 'move'
        if (over !== target) setOver(target)
      },
      onDragLeave: (e: DragEvent) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null) && over === target) setOver(null)
      },
      onDrop: (e: DragEvent) => {
        e.preventDefault()
        setOver(null)
        setDragging(null)
        onDropFile?.(e.dataTransfer.getData(DRAG_TYPE), target === '' ? undefined : target)
      },
    }
  }
  const dropHighlight = (target: DropTarget) => (over === target ? 'outline-2 outline-accent bg-accent-soft' : '')

  const fileRow = (item: FileSummary, nested: boolean) => {
    const checked = selected?.has(item.id) ?? false
    return (
      <div
        key={item.id}
        className={`${rowClass(item.id === currentId)} ${nested ? 'pl-7' : ''} ${dragging?.id === item.id ? 'opacity-50' : ''}`}
        draggable={draggable}
        onDragStart={(e) => {
          e.dataTransfer.setData(DRAG_TYPE, item.id)
          e.dataTransfer.effectAllowed = 'move'
          setDragging(item)
        }}
        onDragEnd={() => {
          setDragging(null)
          setOver(null)
        }}
      >
        <button
          type="button"
          className={`${rowButton} ${selected ? 'flex-row! items-center! justify-start! gap-2' : ''}`}
          {...(selected && { role: 'checkbox', 'aria-checked': checked })}
          onClick={() => (selected ? onSelect?.(item.id) : onOpen(item.id))}
        >
          {selected && (
            <span
              className={`flex size-4.5 flex-none items-center justify-center rounded-sm border ${
                checked ? 'border-accent bg-accent text-white' : 'border-line bg-white'
              }`}
            >
              {checked && <Icon name="check" size={14} />}
            </span>
          )}
          <span className="flex min-w-0 max-w-full flex-col items-start">
            <span className="flex max-w-full items-center gap-1">
              <span className="truncate">{item.title}</span>
              {item.pinned && pinMark}
            </span>
            <span className="text-12 font-normal text-subtle">{new Date(item.updatedAt).toLocaleString('zh-TW', TIME_FORMAT)}</span>
          </span>
        </button>
        {!selected && fileMenu && <ItemMenu label={`「${item.title}」的更多操作`} items={fileMenu(item)} />}
      </div>
    )
  }

  return (
    <>
      {arranged.folders.map(({ folder, files: members }) => {
        // 篩選時含符合檔案的資料夾、只顯示目前資料夾時的資料夾自動展開
        const open = forceOpen || expanded.has(folder.id)
        const color = preview?.id === folder.id ? preview.color : folder.color
        return (
          <div key={folder.id} role="group" aria-label={folder.name}>
            <div className={`${rowClass(false)} ${dropHighlight(folder.id)}`} {...dropZone(folder.id)}>
              <button
                type="button"
                className={`${rowButton} flex-row! items-center! justify-start! gap-1.5`}
                aria-expanded={open}
                disabled={forceOpen}
                onClick={() => onToggle(folder.id)}
              >
                <Icon name={open ? 'collapse' : 'expand'} size={14} />
                <span className="flex" style={color ? { color } : undefined}>
                  <Icon name="folder" size={18} />
                </span>
                <span className="truncate">{folder.name}</span>
                {folder.pinned && pinMark}
              </button>
              {!selected && folderMenu && <ItemMenu label={`「${folder.name}」的更多操作`} items={folderMenu(folder, members.length)} />}
            </div>
            {open && members.map((item) => fileRow(item, true))}
          </div>
        )
      })}
      {filtering && arranged.folders.length === 0 && arranged.files.length === 0 && (
        <p className="m-0 px-2.5 py-2 text-13 text-subtle">沒有符合的檔案</p>
      )}
      <div className={`flex min-h-2 flex-col rounded-lg ${dragging ? 'min-h-9' : ''} ${dropHighlight('')}`} {...dropZone('')}>
        {arranged.files.map((item) => fileRow(item, false))}
      </div>
    </>
  )
}
