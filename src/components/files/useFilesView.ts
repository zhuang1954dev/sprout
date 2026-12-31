import { useState } from 'react'
import type { FileFilter, FileSort } from '../../core/fileList'
import { NO_FILTER } from '../../core/fileList'
import { createCurrentFolderOnlyStorage } from '../../storage/currentFolderOnly'
import { createFileSortStorage } from '../../storage/fileSort'
import { createFolderExpandedStorage } from '../../storage/folderExpanded'

const expandedStorage = createFolderExpandedStorage()
const sortStorage = createFileSortStorage()
const currentOnlyStorage = createCurrentFolderOnlyStorage()

/** 「所有檔案」的顯示方式：離開這一頁再回來時保留；篩選條件重新整理後清空，其餘這台裝置會記住 */
export function useFilesView() {
  const [filter, setFilterState] = useState<FileFilter>(NO_FILTER)
  const [filterOpen, setFilterOpen] = useState(false)
  const [sort, setSortState] = useState<FileSort>(() => sortStorage.get())
  const [currentOnly, setCurrentOnlyState] = useState(() => currentOnlyStorage.get())
  const [expanded, setExpandedState] = useState(() => expandedStorage.get())
  /** 剛新增或匯入的資料夾：不符合篩選時也顯示，直到更改條件或離開這一頁 */
  const [revealed, setRevealed] = useState<ReadonlySet<string>>(new Set())

  const setExpanded = (next: Set<string>) => {
    expandedStorage.set(next)
    setExpandedState(next)
  }
  /** 剛匯入的資料夾：清單出現它之後捲到看得見的位置 */
  const [scrollTo, setScrollTo] = useState<string | null>(null)
  const expand = (id: string) => {
    if (!expanded.has(id)) setExpanded(new Set(expanded).add(id))
  }
  const reveal = (folderId: string) => setRevealed((prev) => new Set(prev).add(folderId))

  return {
    filter,
    filterOpen,
    sort,
    currentOnly,
    expanded,
    revealed,
    setFilterOpen,
    setFilter: (next: FileFilter) => {
      setFilterState(next)
      setRevealed(new Set())
    },
    setSort: (next: FileSort) => {
      sortStorage.set(next)
      setSortState(next)
    },
    setCurrentOnly: (next: boolean) => {
      currentOnlyStorage.set(next)
      setCurrentOnlyState(next)
      setRevealed(new Set())
    },
    toggleFolder: (id: string) => {
      const next = new Set(expanded)
      if (!next.delete(id)) next.add(id)
      setExpanded(next)
    },
    expand,
    reveal,
    scrollTo,
    scrolled: () => setScrollTo(null),
    /** 展開並顯示剛匯入的資料夾 */
    showFolder: (id: string) => {
      expand(id)
      reveal(id)
      setScrollTo(id)
    },
    /** 離開這一頁 */
    leave: () => {
      setFilterOpen(false)
      setRevealed(new Set())
      setScrollTo(null)
    },
  }
}

export type FilesView = ReturnType<typeof useFilesView>
