import { INDEPENDENT_NOTES } from './features'
import { parseInline } from './inlineMarks'
import type { NodeBox } from './layout'
import type { Canvas, Point, Segment } from './model'
import { pointAt, relationCurve } from './relationPath'
import { relationsOf } from './relations'

/** 搜尋條件：關鍵字與勾選的標籤 ID */
export interface SearchQuery {
  keyword: string
  tagIds: string[]
}

/** 符合的項目：節點或關聯線 */
export interface SearchHit {
  kind: 'node' | 'relation'
  id: string
}

export const EMPTY_QUERY: SearchQuery = { keyword: '', tagIds: [] }

/** 有輸入關鍵字（不含前後空白）或有勾選標籤時才篩選 */
export function isSearchActive(query: SearchQuery): boolean {
  return query.keyword.trim() !== '' || query.tagIds.length > 0
}

/** 顯示的文字：去掉行內記號與連結網址，不含公式與圖片 */
function displayText(content: Segment[] | undefined): string {
  return (content ?? [])
    .map((segment) => (segment.type === 'text' ? parseInline(segment.text).map((leaf) => leaf.text).join('') : '\n'))
    .join('')
}

const includes = (text: string, keyword: string) => text.toLocaleLowerCase().includes(keyword)

/**
 * 找出符合的節點與線：關鍵字比對節點內容與備註、線的標籤與備註（不分大小寫）；
 * 標籤為任一符合，線沒有標籤；兩者同時使用時都要符合。
 * 依 boxes（全部展開時的版面）由上到下、再由左到右排序，線以標籤所在位置排序；沒有篩選時為空
 */
export function searchCanvas(canvas: Canvas, query: SearchQuery, boxes: Record<string, NodeBox>): SearchHit[] {
  if (!isSearchActive(query)) return []
  const keyword = query.keyword.trim().toLocaleLowerCase()
  const tagIds = new Set(query.tagIds)
  const hits: { hit: SearchHit; at: Point }[] = []

  for (const node of Object.values(canvas.nodes)) {
    const box = boxes[node.id]
    if (!box) continue
    if (tagIds.size > 0 && !(node.tags ?? []).some((id) => tagIds.has(id))) continue
    if (keyword && !includes(displayText(node.content), keyword) && !(INDEPENDENT_NOTES && includes(displayText(node.note), keyword))) continue
    hits.push({ hit: { kind: 'node', id: node.id }, at: { x: box.x + box.width / 2, y: box.y + box.height / 2 } })
  }

  if (tagIds.size === 0) {
    for (const relation of Object.values(relationsOf(canvas))) {
      const source = boxes[relation.sourceId]
      const target = boxes[relation.targetId]
      if (!source || !target) continue
      if (!includes(relation.label, keyword) && !(INDEPENDENT_NOTES && includes(displayText(relation.note), keyword))) continue
      const at = pointAt(relationCurve(source, target, relation), relation.labelPosition ?? 0.5)
      hits.push({ hit: { kind: 'relation', id: relation.id }, at })
    }
  }

  return hits.sort((a, b) => a.at.y - b.at.y || a.at.x - b.at.x).map(({ hit }) => hit)
}
