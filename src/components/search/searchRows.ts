import { formatFileDate } from '../../core/fileDate'
import type { Canvas } from '../../core/model'
import type { SearchHit, SearchQuery } from '../../core/search'
import { describeHit, matchesName } from '../../core/search'
import type { FileSummary } from '../../storage/storage'
import type { IconName } from '../Icon'
import type { SearchAction } from './searchActions'

export type SearchGroup = 'node' | 'relation' | 'action' | 'file'

/** 清單中的一列 */
export interface SearchRow {
  id: string
  group: SearchGroup
  icon?: IconName
  label: string
  detail?: string
  disabled?: boolean
  /** 節點與關聯線：選取後跳轉 */
  hit?: SearchHit
  /** 動作與檔案：選取後執行 */
  run?: () => void
}

export const GROUP_LABELS: Record<SearchGroup, string> = { node: '節點', relation: '關聯線', action: '動作', file: '檔案' }

export const rowIdOf = (hit: SearchHit) => `${hit.kind}:${hit.id}`

interface Sources {
  canvas: Canvas
  query: SearchQuery
  hits: readonly SearchHit[]
  actions: readonly SearchAction[]
  files: readonly FileSummary[]
  onOpenFile: (id: string) => void
}

/** 依節點、關聯線、動作、檔案排列；沒有輸入文字（只勾選標籤）時不列動作與檔案 */
export function searchRows({ canvas, query, hits, actions, files, onOpenFile }: Sources): SearchRow[] {
  const now = Date.now()
  return [
    ...hits.map((hit): SearchRow => {
      const { label, detail } = describeHit(canvas, hit, query)
      return { id: rowIdOf(hit), group: hit.kind, icon: hit.kind === 'node' ? 'map' : 'relation', label, detail, hit }
    }),
    ...actions
      .filter(({ label }) => matchesName(label, query))
      .map(({ id, icon, label, reason, run }): SearchRow => ({
        id: `action:${id}`,
        group: 'action',
        icon,
        label,
        detail: reason,
        disabled: reason !== undefined,
        run,
      })),
    ...files
      .filter(({ title }) => matchesName(title, query))
      .map(({ id, title, updatedAt }): SearchRow => ({
        id: `file:${id}`,
        group: 'file',
        icon: 'file',
        label: title,
        detail: formatFileDate(updatedAt, now),
        run: () => onOpenFile(id),
      })),
  ]
}
