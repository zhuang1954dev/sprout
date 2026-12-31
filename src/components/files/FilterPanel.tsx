import type { ReactNode, RefObject } from 'react'
import type { FileFilter, FileSort, TimeRange } from '../../core/fileList'
import { NO_FILTER } from '../../core/fileList'
import { ActionButton } from '../page/ActionButton'
import { Popover, PopoverHeader } from '../page/Popover'

const RANGES: [TimeRange, string][] = [
  ['all', '全部時間'],
  ['today', '今天'],
  ['7d', '最近 7 天'],
  ['30d', '最近 30 天'],
  ['custom', '自訂日期'],
]

const SORTS: [FileSort, string][] = [
  [{ key: 'updatedAt', order: 'desc' }, '時間 新→舊'],
  [{ key: 'updatedAt', order: 'asc' }, '時間 舊→新'],
  [{ key: 'name', order: 'asc' }, '名稱 A→Z'],
  [{ key: 'name', order: 'desc' }, '名稱 Z→A'],
]

const field =
  'box-border h-9 w-full min-w-0 rounded-lg border border-line bg-white px-3 font-family-inherit text-14 text-ink outline-none placeholder:text-subtle focus:border-accent mobile:h-11 mobile:text-16'
const textButton = 'h-9 cursor-pointer rounded-lg border-none px-2.75 font-family-inherit text-14 mobile:h-11'

interface Props {
  anchor: RefObject<HTMLElement | null>
  filter: FileFilter
  sort: FileSort
  onFilter: (filter: FileFilter) => void
  onSort: (sort: FileSort) => void
  onClose: () => void
}

/** 「篩選與排序」：在按鈕下方展開（手機從底部），修改立即生效；「清除」清掉檔名與更新時間 */
export function FilterPanel({ anchor, filter, sort, onFilter, onSort, onClose }: Props) {
  const set = (patch: Partial<FileFilter>) => onFilter({ ...filter, ...patch })
  return (
    <Popover label="篩選與排序" anchor={anchor} placement="below" onClose={onClose} className="w-100">
      <PopoverHeader title="篩選與排序">
        <button type="button" className={`${textButton} bg-transparent text-ink hover:bg-hover`} onClick={() => onFilter(NO_FILTER)}>
          清除
        </button>
        <button type="button" className={`${textButton} hidden bg-accent font-semibold text-white mobile:block`} onClick={onClose}>
          完成
        </button>
        <span className="mobile:hidden">
          <ActionButton icon="close" label="關閉" layout="icon" onClick={onClose} />
        </span>
      </PopoverHeader>
      <div className="flex flex-col gap-2 px-3.5 pt-3 pb-4">
        <label className="flex flex-col gap-2 text-subtle">
          檔名
          <input type="search" className={field} placeholder="輸入檔名" value={filter.keyword} onChange={(e) => set({ keyword: e.target.value })} />
        </label>
        <Options label="更新時間">
          {RANGES.map(([range, text]) => (
            <Option key={range} selected={filter.range === range} onSelect={() => set({ range })}>
              {text}
            </Option>
          ))}
        </Options>
        {filter.range === 'custom' && (
          <div className="flex items-center gap-2">
            從
            <input type="date" className={field} aria-label="開始日期" value={filter.from} onChange={(e) => set({ from: e.target.value })} />
            到
            <input type="date" className={field} aria-label="結束日期" value={filter.to} onChange={(e) => set({ to: e.target.value })} />
          </div>
        )}
        <Options label="排序">
          {SORTS.map(([option, text]) => (
            <Option key={text} selected={option.key === sort.key && option.order === sort.order} onSelect={() => onSort(option)}>
              {text}
            </Option>
          ))}
        </Options>
      </div>
    </Popover>
  )
}

function Options({ label, children }: { label: string; children: ReactNode }) {
  return (
    <>
      <span className="mt-1.5 text-subtle">{label}</span>
      <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-1.75">
        {children}
      </div>
    </>
  )
}

function Option({ selected, onSelect, children }: { selected: boolean; onSelect: () => void; children: string }) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      className="h-8 cursor-pointer rounded-lg border-none bg-segment px-2.25 font-family-inherit text-13 text-ink aria-checked:bg-accent-soft aria-checked:font-semibold aria-checked:text-accent-strong aria-checked:outline-2 aria-checked:outline-accent mobile:h-10"
      onClick={onSelect}
    >
      {children}
    </button>
  )
}
