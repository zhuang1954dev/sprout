import { useState } from 'react'
import type { DragEvent, ReactNode } from 'react'
import type { ArrangedFiles } from '../../core/fileList'
import { formatFileDate } from '../../core/fileDate'
import type { FileSelection } from '../../core/fileSelection'
import { folderOf } from '../../core/folders'
import type { Folder } from '../../core/model'
import type { FileSummary } from '../../storage/storage'
import { Icon } from '../Icon'
import type { IconName } from '../Icon'
import { NameField } from './NameField'

interface Props {
  arranged: ArrangedFiles<FileSummary>
  /** 資料夾目前是否展開 */
  isOpen: (folderId: string) => boolean
  /** 所有資料夾固定展開（篩選或只顯示目前資料夾時），不能收合 */
  forceOpen: boolean
  folderIds: ReadonlySet<string>
  selection: FileSelection | null
  /** 正在改名的檔案或資料夾 */
  renaming: string | null
  /** 調整顏色時的預覽 */
  preview: { id: string; color: string | undefined } | null
  onOpenFile: (id: string) => void
  onToggleFolder: (id: string) => void
  onSelectFile: (id: string) => void
  onSelectFolder: (id: string) => void
  /** name 為 null 時保留原名 */
  onRename: (id: string, name: string | null) => void
  /** 拖曳檔案放下：folderId 為 undefined 時移出資料夾 */
  onDropFile: (fileId: string, folderId: string | undefined) => void
}

const DRAG_TYPE = 'application/x-sprout-file'
/** 只有滑鼠等精確指標可以拖曳；觸控不拖曳 */
const canDrag = () => matchMedia('(pointer: fine)').matches
/** 拖曳時的放置目標：資料夾 ID，或 '' 表示不放資料夾的檔案區 */
type DropTarget = string

/** 「所有檔案」的清單：資料夾在前、不放資料夾的檔案在後；左邊固定有勾選框 */
export function FileRows(props: Props) {
  const { arranged, isOpen, forceOpen, folderIds, selection, renaming, preview, onDropFile } = props
  const [now] = useState(() => Date.now())
  const [dragging, setDragging] = useState<FileSummary | null>(null)
  const [over, setOver] = useState<DropTarget | null>(null)

  const endDrag = () => {
    setDragging(null)
    setOver(null)
  }

  /** 放置目標的事件；拖到檔案目前所在的位置時不顯示可放置 */
  const dropZone = (target: DropTarget) => {
    if (!dragging) return {}
    const same = (folderOf(dragging, folderIds) ?? '') === target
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
        endDrag()
        onDropFile(e.dataTransfer.getData(DRAG_TYPE), target === '' ? undefined : target)
      },
    }
  }
  const dropHighlight = (target: DropTarget) => (over === target ? 'outline-2 outline-accent bg-accent-soft' : '')

  const fileRow = (file: FileSummary, nested: boolean) => (
    <Row
      key={file.id}
      name={file.title}
      icon="file"
      pinned={file.pinned === true}
      date={formatFileDate(file.updatedAt, now)}
      selected={selection?.kind === 'files' && selection.ids.includes(file.id)}
      onSelect={() => props.onSelectFile(file.id)}
      onClick={() => props.onOpenFile(file.id)}
      rename={renaming === file.id ? (name) => props.onRename(file.id, name) : undefined}
      className={`${nested ? 'pl-12 mobile:pl-8.5' : ''} ${dragging?.id === file.id ? 'opacity-50' : ''}`}
      drag={{
        draggable: renaming === null && canDrag(),
        onDragStart: (e) => {
          e.dataTransfer.setData(DRAG_TYPE, file.id)
          e.dataTransfer.effectAllowed = 'move'
          setDragging(file)
        },
        onDragEnd: endDrag,
      }}
    />
  )

  const folderRow = (folder: Folder, updatedAt: number, open: boolean) => (
    <Row
      name={folder.name}
      icon="folder"
      color={preview?.id === folder.id ? preview.color : folder.color}
      pinned={folder.pinned === true}
      date={formatFileDate(updatedAt, now)}
      selected={selection?.kind === 'folder' && selection.id === folder.id}
      onSelect={() => props.onSelectFolder(folder.id)}
      onClick={() => props.onToggleFolder(folder.id)}
      expanded={open}
      disabled={forceOpen}
      rename={renaming === folder.id ? (name) => props.onRename(folder.id, name) : undefined}
      className={dropHighlight(folder.id)}
      drag={dropZone(folder.id)}
    />
  )

  return (
    <>
      {arranged.folders.map(({ folder, files, updatedAt }) => {
        const open = isOpen(folder.id)
        return (
          <div key={folder.id} data-folder-id={folder.id} className="mobile:scroll-mb-24" role="group" aria-label={folder.name}>
            {folderRow(folder, updatedAt, open)}
            {open && files.map((file) => fileRow(file, true))}
          </div>
        )
      })}
      <div className={`rounded-lg ${dragging ? 'min-h-9' : ''} ${dropHighlight('')}`} {...dropZone('')}>
        {arranged.files.map((file) => fileRow(file, false))}
      </div>
    </>
  )
}

interface RowProps {
  name: string
  icon: IconName
  color?: string
  pinned: boolean
  date: string
  selected: boolean
  onSelect: () => void
  onClick: () => void
  /** 只有資料夾有：目前是否展開 */
  expanded?: boolean
  disabled?: boolean
  /** 有值時名稱改為輸入框 */
  rename?: (name: string | null) => void
  className?: string
  drag?: {
    draggable?: boolean
    onDragStart?: (e: DragEvent) => void
    onDragEnd?: () => void
    onDragOver?: (e: DragEvent) => void
    onDragLeave?: (e: DragEvent) => void
    onDrop?: (e: DragEvent) => void
  }
}

const rowContent = 'flex h-full min-w-0 flex-1 items-center gap-2.75 mobile:gap-2.25'

function Row({ name, icon, color, pinned, date, selected, onSelect, onClick, expanded, disabled, rename, className = '', drag }: RowProps) {
  const mark = (
    <span className="flex" style={color ? { color } : undefined}>
      <Icon name={icon} size={18} />
    </span>
  )
  const end: ReactNode = (
    <span className="flex flex-none items-center gap-3.5 text-13 font-normal text-subtle">
      {date}
      {expanded !== undefined && <Icon name={expanded ? 'collapse' : 'expand'} size={18} />}
    </span>
  )
  return (
    <div
      className={`box-border flex h-11.5 items-center rounded-lg px-3 mobile:pr-1.5 ${selected ? 'bg-accent-soft font-semibold text-accent-strong' : 'hover:bg-hover'} ${className}`}
      {...drag}
    >
      <button
        type="button"
        role="checkbox"
        aria-checked={selected}
        aria-label={`選取「${name}」`}
        className="-ml-3 flex h-full w-10.5 flex-none cursor-pointer items-center justify-center border-none bg-transparent p-0"
        onClick={onSelect}
      >
        <span className={`box-border flex size-4.5 items-center justify-center rounded-md border-2 [&>svg]:stroke-3 ${selected ? 'border-accent bg-accent text-white' : 'border-faint bg-white'}`}>
          {selected && <Icon name="check" size={14} />}
        </span>
      </button>
      {rename ? (
        <span className={rowContent}>
          {mark}
          <NameField label={`「${name}」的新名稱`} name={name} onDone={rename} />
          {end}
        </span>
      ) : (
        <button
          type="button"
          aria-expanded={expanded}
          className={`${rowContent} cursor-pointer border-none bg-transparent p-0 text-left font-inherit text-inherit disabled:cursor-default`}
          disabled={disabled}
          onClick={onClick}
        >
          {mark}
          <span className="truncate">{name}</span>
          {pinned && (
            <span className="flex-none text-subtle" title="已釘選" aria-label="已釘選">
              <Icon name="pin" size={14} />
            </span>
          )}
          <span className="flex-1" />
          {end}
        </button>
      )}
    </div>
  )
}
