import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { ColorPicker } from './ColorPicker'
import { Icon } from './Icon'
import { usePalette } from './paletteContext'
import { panelButton } from './ui'

/** 側欄上方的小視窗（手機抽屜之上）；點視窗外或 Esc 關閉 */
export function SidebarDialog({ label, onClose, children }: { label: string; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      e.stopImmediatePropagation()
      onClose()
    }
    window.addEventListener('keydown', onKeyDown, true)
    return () => window.removeEventListener('keydown', onKeyDown, true)
  }, [onClose])

  return createPortal(
    <>
      <div className="fixed inset-0 z-50 bg-backdrop" onClick={onClose} />
      <div
        role="dialog"
        aria-label={label}
        className="fixed top-[calc(var(--app-top,0px)_+_--spacing(3))] left-1/2 z-51 flex w-[min(--spacing(90),calc(100vw_-_--spacing(6)))] -translate-x-1/2 flex-col gap-2.5 rounded-lg border border-line bg-white p-3.5 text-ink shadow-panel"
      >
        <div className="text-15 font-semibold">{label}</div>
        {children}
      </div>
    </>,
    document.body,
  )
}

/** 資料夾顏色（只套用在圖示）：選色方式同節點樣式，「預設」為清除顏色；調整中即時預覽 */
export function FolderColorDialog({
  name,
  color,
  onPreview,
  onChange,
  onClose,
}: {
  name: string
  color: string | undefined
  onPreview: (color: string | undefined) => void
  onChange: (color: string | undefined) => void
  onClose: () => void
}) {
  const palette = usePalette()
  const [value, setValue] = useState(color)
  return (
    <SidebarDialog label={`「${name}」的顏色`} onClose={onClose}>
      <ColorPicker
        value={value}
        presets={palette.dark}
        fallback="#1a202c"
        disabled={false}
        onPreview={onPreview}
        onChange={(next) => {
          setValue(next)
          onChange(next)
        }}
      />
      <div className="flex justify-end">
        <button type="button" className={panelButton} onClick={onClose}>
          完成
        </button>
      </div>
    </SidebarDialog>
  )
}

/** 刪除資料夾：全部刪除（含其中檔案）或只刪除資料夾（檔案改為不放資料夾） */
export function DeleteFolderDialog({
  name,
  fileCount,
  onDelete,
  onClose,
}: {
  name: string
  fileCount: number
  onDelete: (withFiles: boolean) => void
  onClose: () => void
}) {
  return (
    <SidebarDialog label={`刪除「${name}」`} onClose={onClose}>
      <p className="m-0 text-14">
        資料夾中有 {fileCount} 個檔案。「全部刪除」會一併刪除這些檔案，刪除後無法復原；「只刪除資料夾」會保留檔案並改為不放資料夾。
      </p>
      <div className="flex flex-wrap justify-end gap-1.5">
        <button type="button" className={panelButton} onClick={onClose}>
          取消
        </button>
        <button type="button" className={panelButton} onClick={() => onDelete(false)}>
          只刪除資料夾
        </button>
        <button type="button" className={`${panelButton} text-danger!`} onClick={() => onDelete(true)}>
          全部刪除
        </button>
      </div>
    </SidebarDialog>
  )
}

const choiceButton =
  'flex min-h-9 w-full cursor-pointer items-center gap-2 rounded-md border-none bg-transparent px-2.5 text-left font-inherit text-14 text-ink hover:enabled:bg-hover disabled:cursor-default disabled:text-faint mobile:min-h-11 mobile:text-15'

/** 移到資料夾：選擇目標資料夾或「不放資料夾」；current 為檔案目前所在（只移動一個檔案時停用該項） */
export function MoveToFolderDialog({
  count,
  folders,
  current,
  onMove,
  onClose,
}: {
  count: number
  folders: { id: string; name: string; color?: string }[]
  /** 只移動一個檔案時為它目前的資料夾（null 為不放資料夾）；多個檔案時為 undefined */
  current?: string | null
  onMove: (folderId: string | undefined) => void
  onClose: () => void
}) {
  return (
    <SidebarDialog label={count === 1 ? '移到資料夾' : `把 ${count} 個檔案移到資料夾`} onClose={onClose}>
      <div className="flex max-h-[60vh] flex-col overflow-y-auto">
        <button type="button" className={choiceButton} disabled={current === null} onClick={() => onMove(undefined)}>
          <Icon name="file" size={18} />
          不放資料夾
        </button>
        {folders.map((folder) => (
          <button
            key={folder.id}
            type="button"
            className={choiceButton}
            disabled={current === folder.id}
            onClick={() => onMove(folder.id)}
          >
            <span className="flex" style={folder.color ? { color: folder.color } : undefined}>
              <Icon name="folder" size={18} />
            </span>
            <span className="truncate">{folder.name}</span>
          </button>
        ))}
      </div>
      <div className="flex justify-end">
        <button type="button" className={panelButton} onClick={onClose}>
          取消
        </button>
      </div>
    </SidebarDialog>
  )
}
