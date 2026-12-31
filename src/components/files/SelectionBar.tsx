import { useRef, useState } from 'react'
import type { ReactNode, RefObject } from 'react'
import type { FileSelection } from '../../core/fileSelection'
import type { Folder } from '../../core/model'
import type { FileSummary } from '../../storage/storage'
import type { IconName } from '../Icon'
import { usePalette } from '../paletteContext'
import { ActionButton } from '../page/ActionButton'
import { ColorSwatches } from '../page/ColorSwatches'
import { Popover } from '../page/Popover'
import { PopoverItem } from '../page/PopoverItem'
import { useOverlay } from '../page/overlays'

/** 勾選後能做的動作 */
export interface SelectionActions {
  rename: (id: string) => void
  setFilePinned: (file: FileSummary, pinned: boolean) => void
  setFolderPinned: (folder: Folder, pinned: boolean) => void
  /** folderId 為 undefined 時改為不放資料夾 */
  move: (ids: readonly string[], folderId: string | undefined) => void
  previewColor: (folder: Folder, color: string | undefined) => void
  setColor: (folder: Folder, color: string | undefined) => void
  exportFile: (file: FileSummary, format: 'json' | 'markdown') => void
  exportFolder: (folder: Folder, format: 'zip' | 'markdown') => void
  removeFile: (file: FileSummary) => void
  removeFolder: (folder: Folder) => void
}

interface Props {
  selection: FileSelection
  files: FileSummary[]
  /** 依清單順序排列的所有資料夾 */
  folders: Folder[]
  actions: SelectionActions
  onClear: () => void
}

type PanelName = 'move' | 'color' | 'export'

/** 勾選後出現在底部的動作列；內容依勾選的是一個檔案、多個檔案或資料夾而不同 */
export function SelectionBar({ selection, files, folders, actions, onClear }: Props) {
  const [panel, setPanel] = useState<PanelName | null>(null)
  const anchor = useRef<HTMLButtonElement>(null)
  useOverlay({ close: onClear })

  const close = () => setPanel(null)
  /** 在上方展開小視窗的按鈕 */
  const opener = (name: PanelName, icon: IconName, label: string) => (
    <ActionButton ref={panel === name ? anchor : undefined} icon={icon} label={label} layout="stack" expanded={panel === name} active={panel === name} onClick={() => setPanel(name)} />
  )
  const action = (icon: IconName, label: string, run: () => void) => <ActionButton icon={icon} label={label} layout="stack" onClick={run} />
  const choose = (run: () => void) => () => {
    close()
    run()
  }

  if (selection.kind === 'folder') {
    const folder = folders.find(({ id }) => id === selection.id)!
    return (
      <>
        <Bar title={folder.name} onClear={onClear}>
          {action('rename', '改名', () => actions.rename(folder.id))}
          {opener('color', 'palette', '顏色')}
          {action('pin', folder.pinned ? '取消釘選' : '釘選', () => actions.setFolderPinned(folder, !folder.pinned))}
          {opener('export', 'export', '匯出')}
          {action('delete', '刪除', () => actions.removeFolder(folder))}
        </Bar>
        {panel === 'color' && <ColorPanel folder={folder} anchor={anchor} actions={actions} onClose={close} />}
        {panel === 'export' && (
          <Popover label="匯出" sheetTitle="匯出" anchor={anchor} placement="above" onClose={close} className="w-50" list>
            <PopoverItem icon="export" label="zip" onClick={choose(() => actions.exportFolder(folder, 'zip'))} />
            <PopoverItem icon="markdown" label="Markdown zip" onClick={choose(() => actions.exportFolder(folder, 'markdown'))} />
          </Popover>
        )}
      </>
    )
  }

  const single = selection.ids.length === 1 ? files.find(({ id }) => id === selection.ids[0]) : undefined
  const movePanel = panel === 'move' && (
    <MovePanel
      title={single ? `把「${single.title}」移到` : `把 ${selection.ids.length} 個檔案移到`}
      current={single}
      folders={folders}
      anchor={anchor}
      onMove={(folderId) => {
        close()
        actions.move(selection.ids, folderId)
      }}
      onClose={close}
    />
  )
  if (!single) {
    return (
      <>
        <Bar title={`已選 ${selection.ids.length} 個`} onClear={onClear}>
          {opener('move', 'folder', '移動')}
        </Bar>
        {movePanel}
      </>
    )
  }
  return (
    <>
      <Bar title={single.title} onClear={onClear}>
        {action('rename', '改名', () => actions.rename(single.id))}
        {action('pin', single.pinned ? '取消釘選' : '釘選', () => actions.setFilePinned(single, !single.pinned))}
        {opener('move', 'folder', '移動')}
        {opener('export', 'export', '匯出')}
        {action('delete', '刪除', () => actions.removeFile(single))}
      </Bar>
      {movePanel}
      {panel === 'export' && (
        <Popover label="匯出" sheetTitle="匯出" anchor={anchor} placement="above" onClose={close} className="w-50" list>
          <PopoverItem icon="file" label="JSON" onClick={choose(() => actions.exportFile(single, 'json'))} />
          <PopoverItem icon="markdown" label="Markdown zip" onClick={choose(() => actions.exportFile(single, 'markdown'))} />
        </Popover>
      )}
    </>
  )
}

/** 電腦排成一列；手機上面一列為名稱與 ✕、下面一列為動作 */
function Bar({ title, onClear, children }: { title: string; onClear: () => void; children: ReactNode }) {
  return (
    <div
      role="toolbar"
      aria-label="勾選後的動作"
      className="absolute bottom-5 left-1/2 z-5 box-border flex max-w-[calc(100%_-_--spacing(6))] -translate-x-1/2 items-center rounded-xl border border-line bg-white px-2 py-1.75 shadow-panel mobile:inset-x-3 mobile:bottom-4.5 mobile:max-w-none mobile:translate-x-0 mobile:flex-wrap mobile:p-1"
    >
      <span className="max-w-50 min-w-0 truncate px-2.5 mobile:max-w-none mobile:flex-1">{title}</span>
      <span className="mx-1.5 h-6 w-px flex-none bg-line mobile:hidden" />
      <div className="flex items-center mobile:order-last mobile:w-full">{children}</div>
      <span className="mx-1.5 h-6 w-px flex-none bg-line mobile:hidden" />
      <ActionButton icon="close" label="取消選取" layout="icon" onClick={onClear} />
    </div>
  )
}

interface PanelProps {
  anchor: RefObject<HTMLElement | null>
  onClose: () => void
}

/** 移動到資料夾；只有一個檔案時標示目前位置，不能選 */
function MovePanel({
  title,
  current,
  folders,
  anchor,
  onMove,
  onClose,
}: PanelProps & { title: string; current: FileSummary | undefined; folders: Folder[]; onMove: (folderId: string | undefined) => void }) {
  const inFolder = current?.folderId !== undefined && folders.some(({ id }) => id === current.folderId) ? current.folderId : undefined
  const here = (folderId: string | undefined) => (current !== undefined && inFolder === folderId ? { disabled: true, note: '目前位置' } : {})
  return (
    <Popover label={title} sheetTitle={title} anchor={anchor} placement="above" onClose={onClose} className="w-60" list>
      <PopoverItem icon="file" label="不放資料夾" {...here(undefined)} onClick={() => onMove(undefined)} />
      {folders.map((folder) => (
        <PopoverItem key={folder.id} icon="folder" iconColor={folder.color} label={folder.name} {...here(folder.id)} onClick={() => onMove(folder.id)} />
      ))}
    </Popover>
  )
}

/** 資料夾顏色：點了立即套用，只套用在圖示 */
function ColorPanel({ folder, anchor, actions, onClose }: PanelProps & { folder: Folder; actions: SelectionActions }) {
  const palette = usePalette()
  return (
    <Popover label={`「${folder.name}」的顏色`} sheetTitle={`「${folder.name}」的顏色`} anchor={anchor} placement="above" onClose={onClose}>
      <ColorSwatches
        value={folder.color}
        presets={palette.dark}
        fallback={palette.dark[0]}
        onPreview={(color) => actions.previewColor(folder, color)}
        onChange={(color) => actions.setColor(folder, color)}
      />
    </Popover>
  )
}
