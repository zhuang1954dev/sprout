import { sameContent } from './mergeFile'
import type { Canvas, MindFile, MindNode, Relation, Tag } from './model'
import { relationsOf } from './relations'
import type { Change, Step } from './step'
import { defaultTagTypeId, tagTypesOf } from './tagTypes'

/**
 * 一步（或其他裝置的修改）牽涉的項目：
 * content 為內容有變動、life 為新增或刪除、ref 為依賴它存在（例如關聯線的兩端節點）
 */
class Touched {
  readonly content = new Set<string>()
  readonly life = new Set<string>()
  readonly ref = new Set<string>()

  /** 記錄項目的變動；一邊沒有時為新增或刪除 */
  item(key: string, { before, after }: Change<unknown>) {
    this.content.add(key)
    if (before === undefined || after === undefined) this.life.add(key)
  }

  add(other: Touched) {
    for (const kind of ['content', 'life', 'ref'] as const) other[kind].forEach((key) => this[kind].add(key))
  }

  /** 改到同一個項目，或一邊新增、刪除另一邊依賴的項目 */
  conflictsWith(other: Touched): boolean {
    const meets = (a: Set<string>, b: Set<string>) => [...a].some((key) => b.has(key))
    return meets(this.content, other.content) || meets(this.life, other.ref) || meets(this.ref, other.life)
  }
}

const canvasKey = (id: string) => `canvas:${id}`
const nodeKey = (canvasId: string, id: string) => `node:${canvasId}:${id}`
const tagKey = (id: string) => `tag:${id}`
const typeKey = (id: string) => `tagType:${id}`

function touchNode(touched: Touched, canvasId: string, id: string, change: Change<MindNode>) {
  const { before, after } = change
  touched.ref.add(canvasKey(canvasId))
  touched.item(nodeKey(canvasId, id), change)
  for (const [one, other] of [
    [before, after],
    [after, before],
  ])
    for (const tagId of one?.tags ?? []) if (!other?.tags?.includes(tagId)) touched.ref.add(tagKey(tagId))
  // 兩邊各自搬移節點時，分開看沒有衝突，合起來可能互為上下層，所以同一張畫布的搬移視為衝突
  if (before && after && before.parentId !== after.parentId) touched.content.add(`move:${canvasId}`)
}

function touchRelation(touched: Touched, canvasId: string, id: string, change: Change<Relation>) {
  touched.ref.add(canvasKey(canvasId))
  touched.item(`relation:${canvasId}:${id}`, change)
  for (const relation of [change.before, change.after]) {
    if (relation) for (const end of [relation.sourceId, relation.targetId]) touched.ref.add(nodeKey(canvasId, end))
  }
}

function touchTag(touched: Touched, id: string, change: Change<Tag>) {
  touched.item(tagKey(id), change)
  for (const tag of [change.before, change.after]) if (tag?.typeId !== undefined) touched.ref.add(typeKey(tag.typeId))
}

function touchDefaultTagType(touched: Touched, { before, after }: Change<string>) {
  touched.content.add('defaultTagType')
  for (const id of [before, after]) if (id !== undefined) touched.ref.add(typeKey(id))
}

function touchedByStep(step: Step): Touched {
  const touched = new Touched()
  for (const [id, change] of Object.entries(step.canvases)) {
    if (change.kind === 'whole') {
      touched.item(canvasKey(id), change.canvas)
      continue
    }
    if (change.fields) {
      touched.ref.add(canvasKey(id))
      touched.content.add(`fields:${id}`)
    }
    for (const [nodeId, node] of Object.entries(change.nodes)) touchNode(touched, id, nodeId, node)
    for (const [relationId, relation] of Object.entries(change.relations)) touchRelation(touched, id, relationId, relation)
  }
  for (const [id, change] of Object.entries(step.tags)) touchTag(touched, id, change)
  for (const [id, change] of Object.entries(step.tagTypes)) touched.item(typeKey(id), change)
  if (step.defaultTagType) touchDefaultTagType(touched, step.defaultTagType)
  return touched
}

/** 兩份清單中內容不同的項目（不比修改時間） */
function* changedItems<T>(before: Record<string, T>, after: Record<string, T>): Generator<[string, Change<T>]> {
  for (const id of new Set([...Object.keys(before), ...Object.keys(after)])) {
    if (!sameContent(before[id], after[id])) yield [id, { before: before[id], after: after[id] }]
  }
}

const fieldsOf = ({ title, layout, rootId }: Canvas) => ({ title, layout, rootId })

/** 收到其他裝置的修改前後，檔案中內容不同的項目 */
function touchedByRemote(before: MindFile, after: MindFile): Touched {
  const touched = new Touched()
  const byId = (file: MindFile) => Object.fromEntries(file.canvases.map((canvas) => [canvas.id, canvas]))
  for (const [id, change] of changedItems(byId(before), byId(after))) {
    if (!change.before || !change.after) {
      touched.item(canvasKey(id), change)
      continue
    }
    if (!sameContent(fieldsOf(change.before), fieldsOf(change.after))) {
      touched.ref.add(canvasKey(id))
      touched.content.add(`fields:${id}`)
    }
    for (const [nodeId, node] of changedItems(change.before.nodes, change.after.nodes)) touchNode(touched, id, nodeId, node)
    for (const [relationId, relation] of changedItems(relationsOf(change.before), relationsOf(change.after))) {
      touchRelation(touched, id, relationId, relation)
    }
  }
  for (const [id, change] of changedItems(before.tags ?? {}, after.tags ?? {})) touchTag(touched, id, change)
  for (const [id, change] of changedItems(tagTypesOf(before), tagTypesOf(after))) touched.item(typeKey(id), change)
  const ids = { before: defaultTagTypeId(before), after: defaultTagTypeId(after) }
  if (ids.before !== ids.after) touchDefaultTagType(touched, ids)
  return touched
}

/**
 * 收到其他裝置的修改（before → after）後仍可使用的步驟：移除和修改的項目有關的步驟；
 * 移除一步後，更遠的步驟若和它有關也移除（例如移除「刪除節點」後，之前「修改該節點」的步驟無法退回）。
 * steps 由最先使用的步驟排到最後使用的
 */
export function stepsWithoutConflict(steps: readonly Step[], before: MindFile, after: MindFile): Step[] {
  const blocked = touchedByRemote(before, after)
  return steps.filter((step) => {
    const touched = touchedByStep(step)
    if (!touched.conflictsWith(blocked)) return true
    blocked.add(touched)
    return false
  })
}
