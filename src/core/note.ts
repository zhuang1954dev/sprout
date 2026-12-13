import { contentEquals, normalizeContent } from './content'
import type { Canvas, Segment } from './model'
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
    return updateRelation(canvas, target.id, next ? { note: next } : { note: undefined, noteType: undefined, noteDisplay: undefined }, now)
  }
  const node = canvas.nodes[target.id]
  if (!node || noteEquals(node.note, next)) return canvas
  const updated = { ...node, updatedAt: now }
  if (next) updated.note = next
  else {
    delete updated.note
    delete updated.noteType
    delete updated.noteDisplay
  }
  return { ...canvas, nodes: { ...canvas.nodes, [node.id]: updated }, updatedAt: now }
}
