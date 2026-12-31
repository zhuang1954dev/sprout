import { parseInline } from './inlineMarks'
import type { NodeBox } from './layout'
import type { Canvas, MindNode, Point, Segment } from './model'
import { flattenNodes } from './navigation'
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

/** 節點是否符合：關鍵字比對內容與備註，標籤為任一符合 */
function nodeMatcher({ keyword: input, tagIds }: SearchQuery): (node: MindNode) => boolean {
  const keyword = input.trim().toLocaleLowerCase()
  const wanted = new Set(tagIds)
  return (node) =>
    (wanted.size === 0 || (node.tags ?? []).some((id) => wanted.has(id))) &&
    (!keyword || includes(displayText(node.content), keyword) || includes(displayText(node.note), keyword))
}

/**
 * 找出符合的節點與線：關鍵字比對節點內容與備註、線的標籤與備註（不分大小寫）；
 * 標籤為任一符合，線沒有標籤；兩者同時使用時都要符合。
 * 先列節點再列線，各自依 boxes（全部展開時的版面）由上到下、再由左到右排序，線以標籤所在位置排序；沒有篩選時為空
 */
export function searchCanvas(canvas: Canvas, query: SearchQuery, boxes: Record<string, NodeBox>): SearchHit[] {
  if (!isSearchActive(query)) return []
  const keyword = query.keyword.trim().toLocaleLowerCase()
  const matches = nodeMatcher(query)
  const nodes: { hit: SearchHit; at: Point }[] = []
  const lines: { hit: SearchHit; at: Point }[] = []

  for (const node of Object.values(canvas.nodes)) {
    const box = boxes[node.id]
    if (!box || !matches(node)) continue
    nodes.push({ hit: { kind: 'node', id: node.id }, at: { x: box.x + box.width / 2, y: box.y + box.height / 2 } })
  }

  if (query.tagIds.length === 0) {
    for (const relation of Object.values(relationsOf(canvas))) {
      const source = boxes[relation.sourceId]
      const target = boxes[relation.targetId]
      if (!source || !target) continue
      if (!includes(relation.label, keyword) && !includes(displayText(relation.note), keyword)) continue
      const at = pointAt(relationCurve(source, target, relation), relation.labelPosition ?? 0.5)
      lines.push({ hit: { kind: 'relation', id: relation.id }, at })
    }
  }

  const byPosition = (list: typeof nodes) => list.sort((a, b) => a.at.y - b.at.y || a.at.x - b.at.x).map(({ hit }) => hit)
  return [...byPosition(nodes), ...byPosition(lines)]
}

/** 其他畫布中符合的節點：依畫布的順序，畫布內依階層由上到下；沒有篩選時為空 */
export function searchOtherCanvases(canvases: readonly Canvas[], currentId: string, query: SearchQuery): { canvas: Canvas; nodeId: string }[] {
  if (!isSearchActive(query)) return []
  const matches = nodeMatcher(query)
  return canvases
    .filter((canvas) => canvas.id !== currentId)
    .flatMap((canvas) => flattenNodes(canvas).flatMap(({ node }) => (matches(node) ? [{ canvas, nodeId: node.id }] : [])))
}

/** 清單中的一列：文字，以及右邊的說明 */
export interface HitDescription {
  label: string
  detail: string
}

const oneLine = (text: string) => text.replace(/\s+/g, ' ').trim()

/** 節點在清單中的名稱；沒有文字時以公式或「圖片」代替 */
function nodeTitle(canvas: Canvas, id: string): string {
  const { content } = canvas.nodes[id]
  const text = oneLine(displayText(content))
  if (text) return text
  const formula = content.find((segment) => segment.type === 'formula')
  if (formula) return oneLine(formula.latex)
  return content.some((segment) => segment.type === 'image') ? '圖片' : '（空白）'
}

/** 備註中含有關鍵字的那一行 */
function matchedNote(note: Segment[] | undefined, keyword: string): string | undefined {
  const line = displayText(note).split('\n').find((text) => includes(text, keyword))
  return line === undefined ? undefined : `備註：${oneLine(line)}`
}

/** 符合的項目在清單中的文字：只有備註符合的節點顯示那段備註，其他節點顯示上層路徑；線顯示兩端的節點 */
export function describeHit(canvas: Canvas, hit: SearchHit, query: SearchQuery): HitDescription {
  const keyword = query.keyword.trim().toLocaleLowerCase()
  if (hit.kind === 'relation') {
    const relation = relationsOf(canvas)[hit.id]
    return {
      label: oneLine(relation.label) || '（沒有文字）',
      detail: `${nodeTitle(canvas, relation.sourceId)} → ${nodeTitle(canvas, relation.targetId)}`,
    }
  }
  const node = canvas.nodes[hit.id]
  const label = nodeTitle(canvas, hit.id)
  const note = keyword && !includes(displayText(node.content), keyword) ? matchedNote(node.note, keyword) : undefined
  if (note) return { label, detail: note }
  return { label, detail: parentPath(canvas, hit.id).join(' / ') }
}

/** 上層節點的名稱，由中心主題往下 */
function parentPath(canvas: Canvas, nodeId: string): string[] {
  const path: string[] = []
  for (let id = canvas.nodes[nodeId].parentId; id !== null; id = canvas.nodes[id].parentId) path.unshift(nodeTitle(canvas, id))
  return path
}

/** 節點的名稱，以及畫布名稱加上層路徑；中心主題和畫布同名時不重複 */
export function describeNode(canvas: Canvas, nodeId: string): HitDescription {
  const [root, ...path] = parentPath(canvas, nodeId)
  const top = root === undefined || root === canvas.title ? [canvas.title] : [canvas.title, root]
  return { label: nodeTitle(canvas, nodeId), detail: [...top, ...path].join(' / ') }
}

/** 名稱含有關鍵字（不分大小寫）；沒有關鍵字時不符合 */
export function matchesName(name: string, query: SearchQuery): boolean {
  const keyword = query.keyword.trim().toLocaleLowerCase()
  return keyword !== '' && includes(name, keyword)
}

/** 名稱符合的畫布，依畫布的順序；畫布沒有標籤，勾選標籤時為空 */
export function searchCanvasNames(canvases: readonly Canvas[], query: SearchQuery): Canvas[] {
  return query.tagIds.length > 0 ? [] : canvases.filter(({ title }) => matchesName(title, query))
}
