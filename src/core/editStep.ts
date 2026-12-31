import { contentEquals } from './content'
import type { MindFile, Segment } from './model'
import type { NoteTarget } from './note'
import type { CanvasChange, Change, Step, StepLocation } from './step'
import { createStep } from './step'

/** 編輯區某個時間點的內容與選取範圍（編輯器單位；沒有選取時兩個值相同） */
export interface EditState {
  content: Segment[]
  selection: [number, number]
}

/** 輸入的種類：打字、刪除、換行；other 為貼上、剪下、縮排、行內格式、插入或修改公式、圖片、連結、表格等，各算一步 */
export type EditKind = 'insert' | 'delete' | 'newline' | 'other'

/** 編輯中的一步：改動前後編輯區的內容與游標，退回與重做時用來還原編輯區 */
export interface EditInfo {
  target: NoteTarget
  kind: EditKind
  before: EditState
  after: EditState
}

/**
 * 記錄編輯中的一步；編輯區的內容沒有變時回傳 null。
 * 編輯區改變但存檔的內容不變時（例如備註前多一行空行）仍算一步，編輯中才能退回
 */
export function createEditStep(before: MindFile, after: MindFile, at: StepLocation, edit: EditInfo, session: string): Step | null {
  if (contentEquals(edit.before.content, edit.after.content)) return null
  const step = createStep(before, after, at) ?? { at, canvases: {}, tags: {}, tagTypes: {} }
  return { ...step, session, edit }
}

/** 游標沒有移動，且為連續打字、連續刪除，或換行後接著打字 */
export function continuesEdit(previous: Omit<EditInfo, 'target'>, next: Omit<EditInfo, 'target'>): boolean {
  const same = (next.kind === 'insert' && (previous.kind === 'insert' || previous.kind === 'newline')) || (next.kind === 'delete' && previous.kind === 'delete')
  return same && previous.after.selection[0] === next.before.selection[0] && previous.after.selection[1] === next.before.selection[1]
}

/**
 * next 是否和前一步合成一步：同一次編輯中，游標沒有移動，且為連續打字、連續刪除，或換行後接著打字。
 * 換行、打字和刪除互相切換、移動游標後再輸入時開始新的一步；停頓不影響
 */
export function canMergeEdit(previous: Step, next: Step): boolean {
  const [a, b] = [previous.edit, next.edit]
  if (!a || !b || previous.session !== next.session) return false
  if (a.target.kind !== b.target.kind || a.target.id !== b.target.id) return false
  return continuesEdit(a, b)
}

function mergeChanges<T>(previous: Record<string, Change<T>>, next: Record<string, Change<T>>): Record<string, Change<T>> {
  const result = { ...previous }
  for (const [id, change] of Object.entries(next)) result[id] = previous[id] ? { ...change, before: previous[id].before } : change
  return result
}

/** 兩步在畫布中的改動合成一步（沒有新增或刪除畫布時） */
export function mergeCanvasChanges(previous: Step, next: Step): Record<string, CanvasChange> {
  const canvases: Record<string, CanvasChange> = { ...previous.canvases }
  for (const [id, change] of Object.entries(next.canvases)) {
    const earlier = previous.canvases[id]
    canvases[id] =
      earlier?.kind === 'items' && change.kind === 'items'
        ? {
            kind: 'items',
            ...((earlier.fields || change.fields) && {
              fields: { before: (earlier.fields ?? change.fields)?.before, after: (change.fields ?? earlier.fields)?.after },
            }),
            nodes: mergeChanges(earlier.nodes, change.nodes),
            relations: mergeChanges(earlier.relations, change.relations),
          }
        : change
  }
  return canvases
}

/** 合併兩個編輯步驟（編輯內容只會改到畫布中的節點、關聯線與畫布名稱）；須先以 canMergeEdit 判斷 */
export function mergeEditSteps(previous: Step, next: Step): Step {
  return { ...next, canvases: mergeCanvasChanges(previous, next), edit: { ...next.edit!, before: previous.edit!.before } }
}
