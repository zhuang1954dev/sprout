import { useCallback, useEffect, useState } from 'react'
import type { Folder } from '../../core/model'
import type { FileSummary } from '../../storage/storage'
import type { FileSession } from '../../store/fileSession'
import type { FolderSession } from '../../store/folderSession'

/** 背景同步可能新增或刪除其他檔案，定期重新讀取清單 */
const REFRESH_INTERVAL = 10_000

export interface FileListData {
  files: FileSummary[]
  folders: Folder[]
}

/** 檔案與資料夾清單：讀取前先存檔；key 改變時重新讀取。尚未讀取完成時 list 為 null */
export function useFileList(session: FileSession, folders: FolderSession, key: string) {
  const [list, setList] = useState<FileListData | null>(null)

  const read = useCallback(async (): Promise<FileListData> => {
    await session.flush()
    const [fileList, folderList] = await Promise.all([session.list(), folders.list()])
    return { files: fileList, folders: folderList }
  }, [session, folders])

  useEffect(() => {
    let active = true
    const load = () => void read().then((next) => active && setList(next))
    load()
    const timer = setInterval(load, REFRESH_INTERVAL)
    return () => {
      active = false
      clearInterval(timer)
    }
  }, [read, key])

  const refresh = useCallback(async () => setList(await read()), [read])
  return { list, refresh }
}
