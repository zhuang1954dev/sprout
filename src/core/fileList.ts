import { folderOf } from './folders'
import type { Folder } from './model'

/** 檔案列表需要的檔案資訊 */
export interface ListedFile {
  id: string
  title: string
  updatedAt: number
  folderId?: string
  pinned?: boolean
}

export interface FolderGroup<F extends ListedFile> {
  folder: Folder
  files: F[]
  /** 排序用的更新時間：其中最新檔案的更新時間，空資料夾為建立時間 */
  updatedAt: number
}

export interface ArrangedFiles<F extends ListedFile> {
  folders: FolderGroup<F>[]
  /** 不放資料夾的檔案 */
  files: F[]
}

export type SortKey = 'name' | 'updatedAt'
export type SortOrder = 'asc' | 'desc'

export interface FileSort {
  key: SortKey
  order: SortOrder
}

export const DEFAULT_SORT: FileSort = { key: 'updatedAt', order: 'desc' }

export type TimeRange = 'all' | 'today' | '7d' | '30d' | 'custom'

export interface FileFilter {
  /** 檔名關鍵字：不分大小寫，包含即符合；空白為不篩選 */
  keyword: string
  range: TimeRange
  /** 自訂起訖日期（YYYY-MM-DD，含當天）；空字串為不限 */
  from: string
  to: string
}

export const NO_FILTER: FileFilter = { keyword: '', range: 'all', from: '', to: '' }

const DAY = 24 * 60 * 60 * 1000

/** 依當地時間的日期字串（YYYY-MM-DD）取得當天往後 days 天的 0 點；格式不符時 undefined */
function startOfDate(value: string, days = 0): number | undefined {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value)
  if (!match) return undefined
  return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]) + days).getTime()
}

/** 更新時間的範圍 [from, to)；undefined 為不限 */
export function timeBounds(filter: FileFilter, now: number): { from?: number; to?: number } {
  switch (filter.range) {
    case 'today': {
      const date = new Date(now)
      return { from: new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime() }
    }
    case '7d':
      return { from: now - 7 * DAY }
    case '30d':
      return { from: now - 30 * DAY }
    case 'custom': {
      // 結束日含當天：到隔天 0 點為止
      return { from: startOfDate(filter.from), to: startOfDate(filter.to, 1) }
    }
    default:
      return {}
  }
}

export function isFiltering(filter: FileFilter): boolean {
  return filter.keyword.trim() !== '' || filter.range !== 'all'
}

/** 檔案是否符合篩選：關鍵字與更新時間同時符合 */
export function matchesFilter(file: ListedFile, filter: FileFilter, now: number): boolean {
  const keyword = filter.keyword.trim().toLocaleLowerCase()
  if (keyword && !file.title.toLocaleLowerCase().includes(keyword)) return false
  const { from, to } = timeBounds(filter, now)
  if (from !== undefined && file.updatedAt < from) return false
  if (to !== undefined && file.updatedAt >= to) return false
  return true
}

const collator = new Intl.Collator('zh-TW', { numeric: true, sensitivity: 'base' })
const startsWithHan = (name: string) => /^\p{Script=Han}/u.test(name)
/** 名稱比較：英數字等在前、中文在後（中文依筆畫），數字依大小，不分大小寫 */
const compareNames = (a: string, b: string) => Number(startsWithHan(a)) - Number(startsWithHan(b)) || collator.compare(a, b)

/** 釘選的在前，其餘依排序 */
function sorted<T>(items: T[], pinned: (item: T) => boolean, name: (item: T) => string, updatedAt: (item: T) => number, sort: FileSort): T[] {
  const direction = sort.order === 'asc' ? 1 : -1
  const compare = (a: T, b: T) =>
    sort.key === 'name'
      ? compareNames(name(a), name(b)) || updatedAt(b) - updatedAt(a)
      : updatedAt(a) - updatedAt(b) || compareNames(name(a), name(b))
  return [...items].sort((a, b) => Number(pinned(b)) - Number(pinned(a)) || direction * compare(a, b))
}

/**
 * 最上層先列資料夾、再列不放資料夾的檔案；所屬資料夾已不存在的檔案視為不放資料夾。
 * 篩選時只比對檔案，沒有符合檔案的資料夾不列出
 */
export function arrangeFiles<F extends ListedFile>(
  files: F[],
  folders: Folder[],
  sort: FileSort = DEFAULT_SORT,
  filter: FileFilter = NO_FILTER,
  now: number = Date.now(),
): ArrangedFiles<F> {
  const ids = new Set(folders.map((folder) => folder.id))
  const inFolder = new Map<string, F[]>(folders.map((folder) => [folder.id, []]))
  const loose: F[] = []
  for (const file of files) {
    const id = folderOf(file, ids)
    if (id === undefined) loose.push(file)
    else inFolder.get(id)!.push(file)
  }
  const filtering = isFiltering(filter)
  const visible = (members: F[]) => (filtering ? members.filter((file) => matchesFilter(file, filter, now)) : members)
  const isPinned = (item: { pinned?: boolean }) => item.pinned === true
  const fileName = (file: F) => file.title
  const fileTime = (file: F) => file.updatedAt
  const groups = folders.flatMap((folder): FolderGroup<F>[] => {
    const members = inFolder.get(folder.id)!
    const shown = visible(members)
    if (filtering && shown.length === 0) return []
    return [
      {
        folder,
        files: sorted(shown, isPinned, fileName, fileTime, sort),
        updatedAt: members.length > 0 ? Math.max(...members.map(fileTime)) : folder.createdAt,
      },
    ]
  })
  return {
    folders: sorted(groups, (group) => isPinned(group.folder), (group) => group.folder.name, (group) => group.updatedAt, sort),
    files: sorted(visible(loose), isPinned, fileName, fileTime, sort),
  }
}

/**
 * 只留下目前檔案所在的資料夾與其中檔案；目前檔案不在資料夾（或資料夾已不存在）時，
 * 只留下不放資料夾的檔案
 */
export function onlyCurrentFolder<F extends ListedFile>(
  files: F[],
  folders: Folder[],
  currentId: string,
): { files: F[]; folders: Folder[] } {
  const ids = new Set(folders.map((folder) => folder.id))
  const current = files.find((file) => file.id === currentId)
  const scope = current ? folderOf(current, ids) : undefined
  return {
    files: files.filter((file) => folderOf(file, ids) === scope),
    folders: folders.filter((folder) => folder.id === scope),
  }
}

/**
 * 在已篩選的清單中補上 revealed 的資料夾（剛新增或匯入的），即使不符合篩選或不是目前資料夾；
 * 位置與沒有篩選時的順序相同
 */
export function revealFolders<F extends ListedFile>(
  shown: ArrangedFiles<F>,
  files: F[],
  folders: Folder[],
  sort: FileSort,
  revealed: ReadonlySet<string>,
): ArrangedFiles<F> {
  const visible = new Map(shown.folders.map((group) => [group.folder.id, group]))
  if (![...revealed].some((id) => !visible.has(id))) return shown
  const all = arrangeFiles(files, folders, sort).folders
  return {
    ...shown,
    folders: all.flatMap((group) => visible.get(group.folder.id) ?? (revealed.has(group.folder.id) ? group : [])),
  }
}
