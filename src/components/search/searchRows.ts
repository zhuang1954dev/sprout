import { formatFileDate } from '../../core/fileDate'
import type { Canvas } from '../../core/model'
import type { CanvasTarget } from '../../core/linkSyntax'
import type { SearchHit, SearchQuery } from '../../core/search'
import { describeHit, describeNode, matchesName, searchCanvasNames, searchOtherCanvases } from '../../core/search'
import type { FileSummary } from '../../storage/storage'
import type { IconName } from '../Icon'
import type { SearchAction } from './searchActions'

export type SearchGroup = 'node' | 'canvas' | 'other' | 'relation' | 'action' | 'file'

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
  /** 「連結節點」：要連到的節點，沒有 nodeId 時為整張畫布 */
  target?: CanvasTarget
  /** 動作與檔案：選取後執行 */
  run?: () => void
}

export const GROUP_LABELS: Record<SearchGroup, string> = { node: '節點', canvas: '畫布', other: '其他畫布', relation: '關聯線', action: '動作', file: '檔案' }

export const rowIdOf = (hit: SearchHit) => `${hit.kind}:${hit.id}`

interface Sources {
  canvas: Canvas
  query: SearchQuery
  hits: readonly SearchHit[]
  actions: readonly SearchAction[]
  files: readonly FileSummary[]
  onOpenFile: (id: string) => void
}

const hitRow = (canvas: Canvas, query: SearchQuery, hit: SearchHit): SearchRow => ({
  id: rowIdOf(hit),
  group: hit.kind,
  icon: hit.kind === 'node' ? 'map' : 'relation',
  ...describeHit(canvas, hit, query),
  hit,
})

/** 「連結節點」的清單：目前畫布符合的節點、名稱符合的畫布、其他畫布的節點 */
export function linkRows(canvas: Canvas, canvases: readonly Canvas[], query: SearchQuery, hits: readonly SearchHit[]): SearchRow[] {
  return [
    ...hits.map((hit): SearchRow => ({ ...hitRow(canvas, query, hit), target: { canvasId: canvas.id, nodeId: hit.id } })),
    ...searchCanvasNames(canvases, query).map(({ id, title }): SearchRow => ({
      id: `canvas:${id}`,
      group: 'canvas',
      icon: 'map',
      label: title,
      detail: id === canvas.id ? '目前的畫布' : undefined,
      target: { canvasId: id },
    })),
    ...searchOtherCanvases(canvases, canvas.id, query).map(({ canvas: other, nodeId }): SearchRow => ({
      id: `other:${other.id}:${nodeId}`,
      group: 'other',
      icon: 'map',
      ...describeNode(other, nodeId),
      target: { canvasId: other.id, nodeId },
    })),
  ]
}

/** 依節點、關聯線、動作、檔案排列；沒有輸入文字（只勾選標籤）時不列動作與檔案 */
export function searchRows({ canvas, query, hits, actions, files, onOpenFile }: Sources): SearchRow[] {
  const now = Date.now()
  return [
    ...hits.map((hit) => hitRow(canvas, query, hit)),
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

/** 目前標示的那一列；還沒有移動時為第一個可以選的，直接按 Enter 就能選 */
export const markedRow = (rows: readonly SearchRow[], activeRow: string | null) => rows.find((row) => row.id === activeRow) ?? rows.find((row) => !row.disabled)
