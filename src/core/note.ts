import { contentEquals, normalizeContent } from './content'
import type { Canvas, MindNode, NodeStyle, Relation, Segment } from './model'
import { mergeStyle } from './nodeStyle'
import type { NoteTypeSettings } from './noteTypes'
import { noteTypeStyleOf } from './noteTypes'
import { relationsOf, updateRelation } from './relations'

/** 備註的目標：節點或關聯線 */
export interface NoteTarget {
  kind: 'node' | 'relation'
  id: string
}

/** 整理後的備註；清空時為 undefined（沒有備註） */
export function normalizeNote(note: Segment[]): Segment[] | undefined {
  const next = normalizeContent(note)
  return next.length > 0 ? next : undefined
}

export const noteEquals = (a: Segment[] | undefined, b: Segment[] | undefined) =>
  a === undefined || b === undefined ? a === b : contentEquals(a, b)

export function noteOf(canvas: Canvas, target: NoteTarget): Segment[] | undefined {
  return target.kind === 'node' ? canvas.nodes[target.id]?.note : relationsOf(canvas)[target.id]?.note
}

/** 備註的類型 ID；無類型時為 undefined */
export function noteTypeIdOf(canvas: Canvas, target: NoteTarget): string | undefined {
  return target.kind === 'node' ? canvas.nodes[target.id]?.noteType : relationsOf(canvas)[target.id]?.noteType
}

/** 設定備註的類型（undefined 為無類型）；沒有改變或目標不存在時回傳原畫布 */
export function setNoteType(canvas: Canvas, target: NoteTarget, typeId: string | undefined, now: number = Date.now()): Canvas {
  if (target.kind === 'relation') return updateRelation(canvas, target.id, { noteType: typeId }, now)
  const node = canvas.nodes[target.id]
  if (!node || node.noteType === typeId) return canvas
  const updated = { ...node, updatedAt: now }
  if (typeId === undefined) delete updated.noteType
  else updated.noteType = typeId
  return { ...canvas, nodes: { ...canvas.nodes, [node.id]: updated }, updatedAt: now }
}

/** 保存備註；內容沒有改變或目標不存在時回傳原畫布；清空即刪除備註（連同類型與展開狀態） */
export function setNote(canvas: Canvas, target: NoteTarget, note: Segment[], now: number = Date.now()): Canvas {
  const next = normalizeNote(note)
  if (target.kind === 'relation') {
    const relation = relationsOf(canvas)[target.id]
    if (!relation || noteEquals(relation.note, next)) return canvas
    return updateRelation(canvas, target.id, next ? { note: next } : { note: undefined, noteType: undefined, noteDisplay: undefined, noteStyle: undefined }, now)
  }
  const node = canvas.nodes[target.id]
  if (!node || noteEquals(node.note, next)) return canvas
  const updated = { ...node, updatedAt: now }
  if (next) updated.note = next
  else {
    delete updated.note
    delete updated.noteType
    delete updated.noteDisplay
    delete updated.noteStyle
  }
  return { ...canvas, nodes: { ...canvas.nodes, [node.id]: updated }, updatedAt: now }
}

/** 備註框實際的樣式：類型樣式加上備註自己的樣式（備註的優先） */
export function resolveNoteStyle(item: Pick<MindNode | Relation, 'noteType' | 'noteStyle'>, settings: NoteTypeSettings): NodeStyle {
  const typeStyle = noteTypeStyleOf(settings, item.noteType)
  return item.noteStyle ? { ...typeStyle, ...item.noteStyle } : typeStyle
}

/** 修改備註自己的樣式（值為 undefined 的項目回到類型樣式）；沒有備註、沒有改變或目標不存在時回傳原畫布 */
export function setNoteStyle(canvas: Canvas, target: NoteTarget, patch: Partial<NodeStyle>, now: number = Date.now()): Canvas {
  const item = target.kind === 'node' ? canvas.nodes[target.id] : relationsOf(canvas)[target.id]
  if (!item?.note) return canvas
  const current = item.noteStyle ?? {}
  const merged = mergeStyle(current, patch)
  if (merged === current) return canvas
  const noteStyle = Object.keys(merged).length > 0 ? merged : undefined
  if (target.kind === 'relation') return updateRelation(canvas, target.id, { noteStyle }, now)
  const updated = { ...(item as MindNode), updatedAt: now }
  if (noteStyle) updated.noteStyle = noteStyle
  else delete updated.noteStyle
  return { ...canvas, nodes: { ...canvas.nodes, [target.id]: updated }, updatedAt: now }
}
