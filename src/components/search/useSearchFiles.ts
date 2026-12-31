import { useEffect, useState } from 'react'
import type { FileSummary } from '../../storage/storage'

/** 使用輸入框時讀取檔案清單，最近更新的在前；key 改變時重新讀取 */
export function useSearchFiles(list: () => Promise<FileSummary[]>, active: boolean, key: string): FileSummary[] {
  const [files, setFiles] = useState<FileSummary[]>([])
  useEffect(() => {
    if (!active) return
    let current = true
    list().then(
      (next) => current && setFiles([...next].sort((a, b) => b.updatedAt - a.updatedAt)),
      () => undefined,
    )
    return () => {
      current = false
    }
  }, [list, active, key])
  return files
}
