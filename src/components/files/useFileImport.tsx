import { useRef } from 'react'
import type { ReactNode } from 'react'
import type { Folder } from '../../core/model'
import type { FileSession } from '../../store/fileSession'
import type { FolderSession } from '../../store/folderSession'
import type { NoteTypeStore } from '../../store/noteTypeStore'
import { commitEditing } from '../editorBridge'
import { showToast } from '../toast'
import { importPicked } from './fileTransfer'

interface Options {
  session: FileSession
  folders: FolderSession
  noteTypes: NoteTypeStore
  /** 匯入 JSON 並開啟後 */
  onFile: () => void
  /** 匯入資料夾 zip 後 */
  onFolder: (folder: Folder) => void
}

/** 匯入檔案：pick 開啟選擇檔案的視窗，input 放在畫面上任一處（不顯示） */
export function useFileImport({ session, folders, noteTypes, onFile, onFolder }: Options): { pick: () => void; input: ReactNode } {
  const field = useRef<HTMLInputElement>(null)

  const run = async (picked: File) => {
    commitEditing()
    try {
      const noteTypeIds = new Set(noteTypes.getState().types.map((type) => type.id))
      const result = await importPicked(picked, { session, folders, noteTypeIds })
      if (result.kind === 'rejected') showToast(result.message)
      else if (result.kind === 'folder') onFolder(result.folder)
      else onFile()
    } catch {
      showToast('匯入失敗，請再試一次。')
    }
  }

  return {
    pick: () => field.current?.click(),
    input: (
      <input
        ref={field}
        type="file"
        accept=".json,application/json,.zip,application/zip"
        hidden
        onChange={(e) => {
          const picked = e.target.files?.[0]
          e.target.value = ''
          if (picked) void run(picked)
        }}
      />
    ),
  }
}
