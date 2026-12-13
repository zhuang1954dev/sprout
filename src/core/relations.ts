import { isColor } from './color'
import { isNoteField } from './content'
import { createId } from './id'
import type { ArrowDirection, BorderStyle, Canvas, Point, Relation, RelationStyle } from './model'
import { parseNoteDisplay } from './noteDisplay'
import { BORDER_STYLES, parseNoteStyle } from './nodeStyle'

const EMPTY: Record<string, Relation> = {}

/** 畫布的關聯線（沒有時為空物件） */
export function relationsOf(canvas: Canvas): Record<string, Relation> {
  return canvas.relations ?? EMPTY
}

function withRelations(canvas: Canvas, relations: Record<string, Relation>, now: number): Canvas {
  return { ...canvas, relations, updatedAt: now }
}

/** 建立從 sourceId 到 targetId 的關聯線；兩端相同或節點不存在時不建立 */
export function addRelation(
  canvas: Canvas,
  sourceId: string,
  targetId: string,
  now: number = Date.now(),
): { canvas: Canvas; relationId: string | null } {
  if (sourceId === targetId || !canvas.nodes[sourceId] || !canvas.nodes[targetId]) return { canvas, relationId: null }
  const relation: Relation = { id: createId(), sourceId, targetId, label: '', style: {}, updatedAt: now }
  return {
    canvas: withRelations(canvas, { ...relationsOf(canvas), [relation.id]: relation }, now),
    relationId: relation.id,
  }
}

export function deleteRelation(canvas: Canvas, relationId: string, now: number = Date.now()): Canvas {
  if (!relationsOf(canvas)[relationId]) return canvas
  const relations = { ...relationsOf(canvas) }
  delete relations[relationId]
  return withRelations(canvas, relations, now)
}

/** 刪除任一端節點已不存在的關聯線（例如刪除節點之後） */
export function removeDanglingRelations(canvas: Canvas, now: number = Date.now()): Canvas {
  const relations = relationsOf(canvas)
  const kept = Object.entries(relations).filter(([, r]) => canvas.nodes[r.sourceId] && canvas.nodes[r.targetId])
  if (kept.length === Object.keys(relations).length) return canvas
  return withRelations(canvas, Object.fromEntries(kept), now)
}

/** 可修改的欄位；值為 undefined 時移除該欄位（例如回到自動弧線） */
export type RelationPatch = Partial<Omit<Relation, 'id' | 'sourceId' | 'targetId' | 'updatedAt'>>

/** 更新一條關聯線的欄位；線不存在或沒有變化時不變 */
export function updateRelation(
  canvas: Canvas,
  relationId: string,
  patch: RelationPatch,
  now: number = Date.now(),
): Canvas {
  const relation = relationsOf(canvas)[relationId]
  if (!relation) return canvas
  const next: Record<string, unknown> = { ...relation }
  let changed = false
  for (const [key, value] of Object.entries(patch)) {
    if (next[key] === value) continue
    changed = true
    if (value === undefined) delete next[key]
    else next[key] = value
  }
  if (!changed) return canvas
  return withRelations(canvas, { ...relationsOf(canvas), [relationId]: { ...(next as unknown as Relation), updatedAt: now } }, now)
}

const ARROWS: readonly ArrowDirection[] = ['none', 'target', 'source', 'both']

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const isPoint = (value: unknown): value is Point =>
  isObject(value) && Number.isFinite(value.x) && Number.isFinite(value.y)

/** 只保留合法的樣式欄位；不合法的欄位捨棄（回到預設樣式） */
export function sanitizeRelationStyle(value: unknown): RelationStyle {
  if (!isObject(value)) return {}
  const style: RelationStyle = {}
  if (isColor(value.color)) style.color = value.color
  if (ARROWS.includes(value.arrow as ArrowDirection)) style.arrow = value.arrow as ArrowDirection
  if (BORDER_STYLES.includes(value.lineStyle as BorderStyle)) style.lineStyle = value.lineStyle as BorderStyle
  return style
}

/** 關聯線中可以隨線複製的欄位（不含 ID、兩端與修改時間） */
export type RelationBody = Pick<Relation, 'sourceControl' | 'targetControl' | 'label' | 'labelPosition' | 'style'>

/** 檢查並整理關聯線的內容；必要欄位不對時回傳 null，選填欄位不對時捨棄該欄位 */
export function parseRelationBody(value: unknown): RelationBody | null {
  if (!isObject(value) || typeof value.label !== 'string') return null
  const body: RelationBody = { label: value.label, style: sanitizeRelationStyle(value.style) }
  if (isPoint(value.sourceControl)) body.sourceControl = { x: value.sourceControl.x, y: value.sourceControl.y }
  if (isPoint(value.targetControl)) body.targetControl = { x: value.targetControl.x, y: value.targetControl.y }
  const position = value.labelPosition
  if (typeof position === 'number' && position >= 0 && position <= 1) body.labelPosition = position
  return body
}

/**
 * 檢查檔案中的關聯線：ID 與鍵相同且不是程式保留名稱（例如 `__proto__`）、
 * 兩端是畫布中不同的節點、有標籤文字與修改時間
 */
export function isRelation(id: string, value: unknown, nodes: Record<string, unknown>): value is Relation {
  return (
    !(id in Object.prototype) &&
    isObject(value) &&
    value.id === id &&
    typeof value.sourceId === 'string' &&
    typeof value.targetId === 'string' &&
    value.sourceId !== value.targetId &&
    Object.hasOwn(nodes, value.sourceId) &&
    Object.hasOwn(nodes, value.targetId) &&
    typeof value.label === 'string' &&
    isNoteField(value.note) &&
    typeof value.updatedAt === 'number'
  )
}

/** 整理關聯線的選填欄位（樣式、把手、標籤位置），捨棄不合法的值 */
export function sanitizeRelation(relation: Relation): Relation {
  const { id, sourceId, targetId, updatedAt } = relation
  const result: Relation = { id, sourceId, targetId, updatedAt, ...parseRelationBody(relation)! }
  if (relation.note) result.note = relation.note
  if (typeof relation.noteType === 'string') result.noteType = relation.noteType
  const noteDisplay = parseNoteDisplay(relation.noteDisplay)
  if (noteDisplay) result.noteDisplay = noteDisplay
  const noteStyle = parseNoteStyle(relation.noteStyle)
  if (noteStyle) result.noteStyle = noteStyle
  return result
}
