import type { FileFilter, FileSort, TimeRange } from '../core/fileList'

const field =
  'box-border min-h-8 min-w-0 rounded-md border border-line bg-white px-2 py-1 font-inherit text-13 text-ink mobile:min-h-10 mobile:text-16'

const RANGES: [TimeRange, string][] = [
  ['all', '全部時間'],
  ['today', '今天'],
  ['7d', '最近 7 天'],
  ['30d', '最近 30 天'],
  ['custom', '自訂日期'],
]

const SORTS: [string, string][] = [
  ['updatedAt:desc', '時間 新→舊'],
  ['updatedAt:asc', '時間 舊→新'],
  ['name:asc', '名稱 A→Z'],
  ['name:desc', '名稱 Z→A'],
]

interface Props {
  filter: FileFilter
  sort: FileSort
  onFilter: (filter: FileFilter) => void
  onSort: (sort: FileSort) => void
}

/** 檔案列表的篩選（檔名、更新時間）與排序 */
export function FileListControls({ filter, sort, onFilter, onSort }: Props) {
  const set = (patch: Partial<FileFilter>) => onFilter({ ...filter, ...patch })
  return (
    <div className="mb-1 flex flex-col gap-1 px-2.5">
      <input
        type="search"
        className={field}
        placeholder="篩選檔名"
        aria-label="篩選檔名"
        value={filter.keyword}
        onChange={(e) => set({ keyword: e.target.value })}
      />
      <div className="flex gap-1">
        <select
          className={`${field} flex-1`}
          aria-label="更新時間"
          value={filter.range}
          onChange={(e) => set({ range: e.target.value as TimeRange })}
        >
          {RANGES.map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
        <select
          className={`${field} flex-1`}
          aria-label="排序"
          value={`${sort.key}:${sort.order}`}
          onChange={(e) => {
            const [key, order] = e.target.value.split(':') as [FileSort['key'], FileSort['order']]
            onSort({ key, order })
          }}
        >
          {SORTS.map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </div>
      {filter.range === 'custom' && (
        <>
          <label className="flex items-center gap-1.5 text-12 text-subtle">
            從
            <input type="date" className={`${field} flex-1`} aria-label="開始日期" value={filter.from} onChange={(e) => set({ from: e.target.value })} />
          </label>
          <label className="flex items-center gap-1.5 text-12 text-subtle">
            到
            <input type="date" className={`${field} flex-1`} aria-label="結束日期" value={filter.to} onChange={(e) => set({ to: e.target.value })} />
          </label>
        </>
      )}
    </div>
  )
}
