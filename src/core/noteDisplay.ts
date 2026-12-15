import type { Canvas, MindNode, Relation } from './model'
import type { NoteTarget } from './note'
import { isNoteTypeExpanded } from './noteTypes'
import type { NoteTypeSettings } from './noteTypes'
import { setCollapsed } from './operations'
import { relationsOf } from './relations'

/** 備註手動設定的展開狀態；沒有時依類型預設 */
export type NoteDisplay = NonNullable<MindNode['noteDisplay']>

export const NOTE_DISPLAYS: readonly NoteDisplay[] = ['shown', 'hidden']

type NoteHolder = Pick<MindNode | Relation, 'note' | 'noteType' | 'noteDisplay'>

/** 備註是否展開在畫布上：沒有備註時為 false；沒有手動設定時依類型預設 */
export function isNoteShown(item: NoteHolder, settings: NoteTypeSettings): boolean {
  if (!item.note) return false
  if (item.noteDisplay) return item.noteDisplay === 'shown'
  return isNoteTypeExpanded(settings, item.noteType)
}

function holderOf(canvas: Canvas, target: NoteTarget): NoteHolder | undefined {
  return target.kind === 'node' ? canvas.nodes[target.id] : relationsOf(canvas)[target.id]
}

/** 選取的節點與所有子節點（含選取的節點） */
export function subtreeTargets(canvas: Canvas, nodeId: string): NoteTarget[] {
  if (!canvas.nodes[nodeId]) return []
  const targets: NoteTarget[] = []
  const seen = new Set<string>()
  const stack = [nodeId]
  while (stack.length > 0) {
    const id = stack.pop()!
    if (seen.has(id) || !canvas.nodes[id]) continue
    seen.add(id)
    targets.push({ kind: 'node', id })
    stack.push(...canvas.nodes[id].children)
  }
  return targets
}

/** 畫布上所有節點與關聯線 */
export function canvasTargets(canvas: Canvas): NoteTarget[] {
  return [
    ...Object.keys(canvas.nodes).map((id): NoteTarget => ({ kind: 'node', id })),
    ...Object.keys(relationsOf(canvas)).map((id): NoteTarget => ({ kind: 'relation', id })),
  ]
}

/** 目標中是否有備註可以改成 shown 的狀態（例如全部展開時，有收起的備註才可以作用） */
export function canSetNoteShown(canvas: Canvas, targets: NoteTarget[], shown: boolean, settings: NoteTypeSettings): boolean {
  return targets.some((target) => {
    const item = holderOf(canvas, target)
    return item?.note !== undefined && isNoteShown(item, settings) !== shown
  })
}

/** 節點可以收合：非根節點且有子節點 */
function isCollapsible(node: MindNode): boolean {
  return node.parentId !== null && node.children.length > 0
}

/** 展開／收合子節點及其備註是否可以作用：節點可以收合，或它與子節點有備註 */
export function canToggleSubtree(canvas: Canvas, nodeId: string): boolean {
  const node = canvas.nodes[nodeId]
  if (!node) return false
  return isCollapsible(node) || subtreeTargets(canvas, nodeId).some((target) => canvas.nodes[target.id]?.note !== undefined)
}

/** 展開／收合子節點及其備註的下一步是展開：節點被收合，或它與子節點有收起的備註 */
export function isSubtreeExpandNext(canvas: Canvas, nodeId: string, settings: NoteTypeSettings): boolean {
  const node = canvas.nodes[nodeId]
  if (!node) return false
  return (isCollapsible(node) && node.collapsed === true) || canSetNoteShown(canvas, subtreeTargets(canvas, nodeId), true, settings)
}

/**
 * 展開／收合子節點及其備註：下一步是展開時，取消節點的收合（只有這一層）並展開它與所有子節點的備註；
 * 否則收合節點（根節點不收合）並收起它與所有子節點的備註。沒有改變時回傳原畫布
 */
export function toggleSubtree(canvas: Canvas, nodeId: string, settings: NoteTypeSettings, now: number = Date.now()): Canvas {
  const node = canvas.nodes[nodeId]
  if (!node) return canvas
  const expand = isSubtreeExpandNext(canvas, nodeId, settings)
  const collapsed = isCollapsible(node) ? setCollapsed(canvas, nodeId, !expand, now) : canvas
  return setNoteShown(collapsed, subtreeTargets(canvas, nodeId), expand, settings, now)
}

/** 展開／收合全部子節點及其備註的下一步是展開：子樹中有收合的節點，或它與子節點有收起的備註 */
export function isSubtreeAllExpandNext(canvas: Canvas, nodeId: string, settings: NoteTypeSettings): boolean {
  const targets = subtreeTargets(canvas, nodeId)
  return (
    targets.some(({ id }) => canvas.nodes[id].collapsed === true && canvas.nodes[id].children.length > 0) ||
    canSetNoteShown(canvas, targets, true, settings)
  )
}

/**
 * 展開／收合全部子節點及其備註：下一步是展開時，子樹所有節點取消收合（所有層級）並展開它與所有子節點的備註；
 * 否則只收合節點（根節點不收合，子孫的收合狀態不變）並收起它與所有子節點的備註。沒有改變時回傳原畫布
 */
export function toggleSubtreeAll(canvas: Canvas, nodeId: string, settings: NoteTypeSettings, now: number = Date.now()): Canvas {
  const node = canvas.nodes[nodeId]
  if (!node) return canvas
  const targets = subtreeTargets(canvas, nodeId)
  if (!isSubtreeAllExpandNext(canvas, nodeId, settings)) {
    const collapsed = isCollapsible(node) ? setCollapsed(canvas, nodeId, true, now) : canvas
    return setNoteShown(collapsed, targets, false, settings, now)
  }
  const expanded = targets.reduce((result, { id }) => setCollapsed(result, id, false, now), canvas)
  return setNoteShown(expanded, targets, true, settings, now)
}

/**
 * 把目標的備註設為展開或收起；沒有備註的目標略過。
 * 結果和類型預設相同時記成依類型預設（移除手動設定）。沒有改變時回傳原畫布
 */
export function setNoteShown(
  canvas: Canvas,
  targets: NoteTarget[],
  shown: boolean,
  settings: NoteTypeSettings,
  now: number = Date.now(),
): Canvas {
  let nodes: Record<string, MindNode> | null = null
  let relations: Record<string, Relation> | null = null
  for (const target of targets) {
    const item = holderOf(canvas, target)
    if (!item?.note) continue
    const display: NoteDisplay | undefined = isNoteTypeExpanded(settings, item.noteType) === shown ? undefined : shown ? 'shown' : 'hidden'
    if (item.noteDisplay === display) continue
    const updated = { ...item, updatedAt: now } as MindNode & Relation
    if (display) updated.noteDisplay = display
    else delete updated.noteDisplay
    if (target.kind === 'node') (nodes ??= { ...canvas.nodes })[target.id] = updated
    else (relations ??= { ...relationsOf(canvas) })[target.id] = updated
  }
  if (!nodes && !relations) return canvas
  const next: Canvas = { ...canvas, updatedAt: now }
  if (nodes) next.nodes = nodes
  if (relations) next.relations = relations
  return next
}

/** 整理外部資料中的展開狀態：不合法時為 undefined（依類型預設） */
export function parseNoteDisplay(value: unknown): NoteDisplay | undefined {
  return NOTE_DISPLAYS.find((display) => display === value)
}
