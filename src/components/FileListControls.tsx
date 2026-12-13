import { NO_FILTER } from '../core/fileList'
import type { FileFilter, FileSort, TimeRange } from '../core/fileList'
import { SidebarDialog } from './FolderDialogs'
import { panelButton } from './ui'

const field =
  'box-border min-h-9 w-full min-w-0 rounded-md border border-line bg-white px-2 py-1 font-inherit text-14 text-ink mobile:min-h-10 mobile:text-16'
const label = 'flex flex-col gap-1 text-13 text-muted'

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
  onClose: () => void
}

/** 「篩選與排序」視窗：檔名、更新時間與排序，改了立即生效；「清除」清掉檔名與更新時間 */
export function FileFilterDialog({ filter, sort, onFilter, onSort, onClose }: Props) {
  const set = (patch: Partial<FileFilter>) => onFilter({ ...filter, ...patch })
  return (
    <SidebarDialog label="篩選與排序" onClose={onClose}>
      <label className={label}>
        檔名
        <input
          type="search"
          className={field}
          placeholder="篩選檔名"
          value={filter.keyword}
          onChange={(e) => set({ keyword: e.target.value })}
        />
      </label>
      <label className={label}>
        更新時間
        <select className={field} value={filter.range} onChange={(e) => set({ range: e.target.value as TimeRange })}>
          {RANGES.map(([value, text]) => (
            <option key={value} value={value}>
              {text}
            </option>
          ))}
        </select>
      </label>
      {filter.range === 'custom' && (
        <div className="flex flex-col gap-1.5 pl-2">
          <label className={label}>
            從
            <input type="date" className={field} aria-label="開始日期" value={filter.from} onChange={(e) => set({ from: e.target.value })} />
          </label>
          <label className={label}>
            到
            <input type="date" className={field} aria-label="結束日期" value={filter.to} onChange={(e) => set({ to: e.target.value })} />
          </label>
        </div>
      )}
      <label className={label}>
        排序
        <select
          className={field}
          value={`${sort.key}:${sort.order}`}
          onChange={(e) => {
            const [key, order] = e.target.value.split(':') as [FileSort['key'], FileSort['order']]
            onSort({ key, order })
          }}
        >
          {SORTS.map(([value, text]) => (
            <option key={value} value={value}>
              {text}
            </option>
          ))}
        </select>
      </label>
      <div className="flex justify-between">
        <button type="button" className={`${panelButton} text-danger!`} onClick={() => onFilter(NO_FILTER)}>
          清除
        </button>
        <button type="button" className={panelButton} onClick={onClose}>
          完成
        </button>
      </div>
    </SidebarDialog>
  )
}
