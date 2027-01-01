import type { EditInfo } from './editStep'
import type { Canvas, MindFile, MindNode, Relation, Tag, TagType } from './model'
import { relationsOf } from './relations'
import { defaultTagTypeId, tagTypesOf } from './tagTypes'

/** 一個項目改動前後的內容；新增時沒有 before，刪除時沒有 after */
export interface Change<T> {
  before?: T
  after?: T
}

type Changes<T> = Record<string, Change<T>>

type CanvasFields = Pick<Canvas, 'title' | 'layout' | 'editLock' | 'rootId'>

/** 畫布的改動：新增或刪除整張畫布（index 為在檔案中的位置），或畫布中有變動的項目 */
export type CanvasChange =
  | { kind: 'whole'; index: number; canvas: Change<Canvas> }
  | { kind: 'items'; fields?: Change<CanvasFields>; nodes: Changes<MindNode>; relations: Changes<Relation> }

/** 步驟發生的位置，復原、重做後依此顯示 */
export interface StepLocation {
  canvasId: string
  nodeId: string | null
}

/** 復原紀錄的一步：只記錄有變動的項目；檔名、所屬資料夾與釘選不納入 */
export interface Step {
  at: StepLocation
  canvases: Record<string, CanvasChange>
  tags: Changes<Tag>
  tagTypes: Changes<TagType>
  /** 預設標籤類型的 ID */
  defaultTagType?: Change<string>
  /** 在哪一次編輯中發生；不在編輯中時省略 */
  session?: string
  /** 編輯區的改動；不是輸入內容時省略（例如編輯中設定樣式） */
  edit?: EditInfo
}

type Side = keyof Change<unknown>

interface Versioned {
  updatedAt: number
}

function diffItems<T>(before: Record<string, T>, after: Record<string, T>): Changes<T> {
  const changes: Changes<T> = {}
  if (before === after) return changes
  for (const [id, item] of Object.entries(before)) {
    if (!(id in after)) changes[id] = { before: item }
    else if (after[id] !== item) changes[id] = { before: item, after: after[id] }
  }
  for (const [id, item] of Object.entries(after)) if (!(id in before)) changes[id] = { after: item }
  return changes
}

const isEmpty = (record: object) => Object.keys(record).length === 0

const fieldsOf = ({ title, layout, editLock, rootId }: Canvas): CanvasFields => ({ title, layout, editLock, rootId })

function diffCanvas(before: Canvas, after: Canvas): CanvasChange | null {
  const nodes = diffItems(before.nodes, after.nodes)
  const relations = diffItems(relationsOf(before), relationsOf(after))
  const sameFields = before.title === after.title && before.layout === after.layout && before.editLock === after.editLock && before.rootId === after.rootId
  if (sameFields && isEmpty(nodes) && isEmpty(relations)) return null
  return {
    kind: 'items',
    ...(!sameFields && { fields: { before: fieldsOf(before), after: fieldsOf(after) } }),
    nodes,
    relations,
  }
}

function diffCanvases(before: Canvas[], after: Canvas[]): Record<string, CanvasChange> {
  const changes: Record<string, CanvasChange> = {}
  const next = new Map(after.map((canvas) => [canvas.id, canvas]))
  const previous = new Set(before.map((canvas) => canvas.id))
  before.forEach((canvas, index) => {
    const other = next.get(canvas.id)
    if (!other) changes[canvas.id] = { kind: 'whole', index, canvas: { before: canvas } }
    else if (other !== canvas) {
      const change = diffCanvas(canvas, other)
      if (change) changes[canvas.id] = change
    }
  })
  after.forEach((canvas, index) => {
    if (!previous.has(canvas.id)) changes[canvas.id] = { kind: 'whole', index, canvas: { after: canvas } }
  })
  return changes
}

/** 比對修改前後的檔案（沒變的項目須為同一個物件），記錄有變動的項目；都沒變時回傳 null */
export function createStep(before: MindFile, after: MindFile, at: StepLocation): Step | null {
  const step: Step = {
    at,
    canvases: diffCanvases(before.canvases, after.canvases),
    tags: diffItems(before.tags ?? {}, after.tags ?? {}),
    tagTypes: diffItems(tagTypesOf(before), tagTypesOf(after)),
  }
  if (before.defaultTagType !== after.defaultTagType) {
    step.defaultTagType = { before: defaultTagTypeId(before), after: defaultTagTypeId(after) }
  }
  return hasChanges(step) ? step : null
}

/** 是否改到檔案的內容；只改變編輯區的步驟為 false */
export function hasChanges(step: Step): boolean {
  return !isEmpty(step.canvases) || !isEmpty(step.tags) || !isEmpty(step.tagTypes) || step.defaultTagType !== undefined
}

/** 把有變動的項目換成 side 的內容，修改時間為 now；沒有變動時回傳原物件 */
function applyItems<T extends Versioned>(items: Record<string, T>, changes: Changes<T>, side: Side, now: number): Record<string, T> {
  if (isEmpty(changes)) return items
  const result = { ...items }
  for (const [id, change] of Object.entries(changes)) {
    const item = change[side]
    if (item) result[id] = { ...item, updatedAt: now }
    else delete result[id]
  }
  return result
}

function applyCanvas(canvas: Canvas, change: CanvasChange & { kind: 'items' }, side: Side, now: number): Canvas {
  const next: Canvas = {
    ...canvas,
    ...change.fields?.[side],
    nodes: applyItems(canvas.nodes, change.nodes, side, now),
    updatedAt: now,
  }
  // 雲端不接受值為 undefined 的欄位
  if (next.editLock === undefined) delete next.editLock
  if (!isEmpty(change.relations)) {
    next.relations = applyItems(relationsOf(canvas), change.relations, side, now)
    if (isEmpty(next.relations)) delete next.relations
  }
  return next
}

function applyCanvases(canvases: Canvas[], changes: Record<string, CanvasChange>, side: Side, now: number): Canvas[] {
  if (isEmpty(changes)) return canvases
  const result: Canvas[] = []
  for (const canvas of canvases) {
    const change = changes[canvas.id]
    if (!change) result.push(canvas)
    else if (change.kind === 'items') result.push(applyCanvas(canvas, change, side, now))
  }
  const restored = Object.values(changes).flatMap((change) => {
    const canvas = change.kind === 'whole' ? change.canvas[side] : undefined
    return change.kind === 'whole' && canvas ? [{ index: change.index, canvas }] : []
  })
  restored.sort((a, b) => a.index - b.index)
  for (const { index, canvas } of restored) result.splice(index, 0, { ...canvas, updatedAt: now })
  // 其他畫布已被其他裝置刪除時，保留最後一張
  return result.length > 0 ? result : canvases
}

function applyStep(file: MindFile, step: Step, side: Side, now: number): MindFile {
  if (!hasChanges(step)) return file
  const next: MindFile = { ...file, canvases: applyCanvases(file.canvases, step.canvases, side, now), updatedAt: now }
  if (!isEmpty(step.tags)) {
    next.tags = applyItems(file.tags ?? {}, step.tags, side, now)
    if (isEmpty(next.tags)) delete next.tags
  }
  if (!isEmpty(step.tagTypes)) next.tagTypes = applyItems(tagTypesOf(file), step.tagTypes, side, now)
  // 明確記錄 ID 與時間：移除這個欄位時，合併會取回雲端的指定
  const defaultId = step.defaultTagType?.[side]
  if (defaultId !== undefined) next.defaultTagType = { id: defaultId, updatedAt: now }
  return next
}

/** 改回這一步：只還原這一步改過的項目，並視為一次新的修改（修改時間為 now）；其他項目維持目前內容 */
export function undoStep(file: MindFile, step: Step, now: number = Date.now()): MindFile {
  return applyStep(file, step, 'before', now)
}

/** 重做這一步，規則同 undoStep */
export function redoStep(file: MindFile, step: Step, now: number = Date.now()): MindFile {
  return applyStep(file, step, 'after', now)
}
