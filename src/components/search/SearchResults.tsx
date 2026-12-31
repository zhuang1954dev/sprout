import { useEffect, useRef } from 'react'
import { PopoverItem } from '../page/PopoverItem'
import type { SearchRow } from './searchRows'
import { GROUP_LABELS } from './searchRows'

interface Props {
  rows: readonly SearchRow[]
  activeId: string | null
  onPick: (row: SearchRow) => void
}

/** 輸入框上方的結果清單 */
export function SearchResults({ rows, activeId, onPick }: Props) {
  const list = useRef<HTMLDivElement>(null)

  useEffect(() => {
    list.current?.querySelector('[aria-current]')?.scrollIntoView({ block: 'nearest' })
  }, [activeId])

  if (rows.length === 0) return <div className="px-3 py-2 text-14 text-subtle">沒有符合的項目</div>
  return (
    <div ref={list}>
      {rows.map((row, i) => (
        <div key={row.id}>
          {row.group !== rows[i - 1]?.group && <div className="px-3 pt-2 pb-1 text-12 text-subtle">{GROUP_LABELS[row.group]}</div>}
          <PopoverItem
            icon={row.icon}
            label={row.label}
            note={row.detail}
            disabled={row.disabled}
            active={row.id === activeId}
            dense
            onClick={() => onPick(row)}
          />
        </div>
      ))}
    </div>
  )
}
