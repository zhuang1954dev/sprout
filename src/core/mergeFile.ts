import { mergeOrganization } from './folders'
import type { Canvas, MindFile, MindNode, Relation, Tag } from './model'
import { relationsOf, removeDanglingRelations } from './relations'
import { clearMissingTagTypes, mergeTagTypes } from './tagTypes'

type Nodes = Record<string, MindNode>

interface Versioned {
  updatedAt: number
}

const changed = (item: Versioned, base: Versioned | undefined) => !base || item.updatedAt !== base.updatedAt

/** 兩邊都有的節點或關聯線：只有一邊改過取那邊，都改過取修改時間較晚者 */
function pickNode<T extends Versioned>(local: T, remote: T, base: T | undefined): T {
  if (base) {
    if (!changed(local, base)) return remote
    if (!changed(remote, base)) return local
  }
  return remote.updatedAt > local.updatedAt ? remote : local
}

/** 只有一邊改過的欄位取那邊，都改過取修改時間較晚者 */
function pickField<F extends { updatedAt: number }, T>(local: F, remote: F, base: F | undefined, value: (item: F) => T): T {
  if (base) {
    if (value(local) === value(base)) return value(remote)
    if (value(remote) === value(base)) return value(local)
  }
  return remote.updatedAt > local.updatedAt ? value(remote) : value(local)
}

/** 加入節點與它在 source 中的祖先、子孫 */
function rescue(id: string, source: Nodes, result: Nodes) {
  let current: string | null = source[id].parentId
  while (current !== null && !result[current] && source[current]) {
    result[current] = source[current]
    current = source[current].parentId
  }
  const stack = [id]
  while (stack.length > 0) {
    const nodeId = stack.pop()!
    if (!source[nodeId]) continue
    result[nodeId] ??= source[nodeId]
    stack.push(...source[nodeId].children)
  }
}

function reachesRoot(nodes: Nodes, id: string, rootId: string): boolean {
  const seen = new Set<string>()
  let current: string | null = id
  while (current !== null && !seen.has(current)) {
    if (current === rootId) return true
    seen.add(current)
    current = nodes[current]?.parentId ?? null
  }
  return false
}

/** 依各節點的 parentId 重建 children：保留原順序，缺少的依另一邊的順序補在後面；接不回根節點的改掛在根節點下 */
function repairTree(nodes: Nodes, rootId: string, local: Nodes, remote: Nodes): Nodes {
  const result: Nodes = { ...nodes }
  for (const id of Object.keys(result).sort()) {
    if (id !== rootId && !reachesRoot(result, id, rootId)) result[id] = { ...result[id], parentId: rootId }
  }
  const byParent = new Map<string, string[]>()
  for (const node of Object.values(result)) {
    if (node.parentId === null) continue
    byParent.set(node.parentId, [...(byParent.get(node.parentId) ?? []), node.id])
  }
  for (const [parentId, ids] of byParent) {
    const parent = result[parentId]
    const order = [...parent.children, ...(local[parentId]?.children ?? []), ...(remote[parentId]?.children ?? []), ...ids.sort()]
    const children = [...new Set(order)].filter((id) => result[id]?.parentId === parentId)
    if (children.join() !== parent.children.join()) result[parentId] = { ...parent, children }
  }
  for (const node of Object.values(result)) {
    if (!byParent.has(node.id) && node.children.length > 0) result[node.id] = { ...node, children: [] }
  }
  return result
}

/**
 * 以上次同步的版本（base）為基準合併同一個畫布：一個節點一個節點比對，
 * 同一節點都改過取修改時間較晚者；一邊刪除、一邊修改時保留修改的節點（含祖先與子孫）
 */
export function mergeCanvas(base: Canvas | undefined, local: Canvas, remote: Canvas): Canvas {
  const baseNodes = base?.nodes ?? {}
  const nodes: Nodes = {}
  const rescued: [string, Nodes][] = []
  for (const id of new Set([...Object.keys(local.nodes), ...Object.keys(remote.nodes)])) {
    const l = local.nodes[id]
    const r = remote.nodes[id]
    const b = baseNodes[id]
    if (l && r) nodes[id] = pickNode(l, r, b)
    else {
      const [node, source] = l ? [l, local.nodes] : [r, remote.nodes]
      if (!b) nodes[id] = node
      else if (changed(node, b)) rescued.push([id, source])
    }
  }
  for (const [id, source] of rescued) rescue(id, source, nodes)

  const merged: Canvas = {
    ...local,
    title: pickField(local, remote, base, (canvas) => canvas.title),
    layout: pickField(local, remote, base, (canvas) => canvas.layout),
    nodes: repairTree(nodes, local.rootId, local.nodes, remote.nodes),
    updatedAt: Math.max(local.updatedAt, remote.updatedAt),
  }
  const editLock = pickField(local, remote, base, (canvas) => canvas.editLock)
  if (editLock) merged.editLock = editLock
  else delete merged.editLock
  delete merged.relations
  const relations = mergeRelations(base, local, remote)
  if (Object.keys(relations).length > 0) merged.relations = relations
  // 合併後任一端節點已不存在的線刪除
  return removeDanglingRelations(merged, merged.updatedAt)
}

/**
 * 關聯線一條一條比對：兩邊都有時只有一邊改過取那邊、都改過取較晚者；
 * 只有一邊有時，上次同步時沒有就是新增（保留），有就是另一邊刪除（這邊改過才保留）
 */
function mergeRelations(base: Canvas | undefined, local: Canvas, remote: Canvas): Record<string, Relation> {
  const baseRelations = base ? relationsOf(base) : {}
  const localRelations = relationsOf(local)
  const remoteRelations = relationsOf(remote)
  const result: Record<string, Relation> = {}
  for (const id of new Set([...Object.keys(localRelations), ...Object.keys(remoteRelations)])) {
    const l = localRelations[id]
    const r = remoteRelations[id]
    const b = baseRelations[id]
    if (l && r) result[id] = pickNode(l, r, b)
    else {
      const relation = l ?? r
      if (!b || changed(relation, b)) result[id] = relation
    }
  }
  return result
}

/**
 * 標籤清單一個一個比對：兩邊都有時只有一邊改過取那邊、都改過取較晚者（改名、改顏色）；
 * 只有一邊有時，上次同步時沒有就是新增（保留），有就是另一邊刪除（合併後仍有節點使用才保留）
 */
function mergeTags(base: MindFile | undefined, local: MindFile, remote: MindFile, canvases: Canvas[]): Record<string, Tag> {
  const baseTags = base?.tags ?? {}
  const localTags = local.tags ?? {}
  const remoteTags = remote.tags ?? {}
  const used = new Set(canvases.flatMap((canvas) => Object.values(canvas.nodes).flatMap((node) => node.tags ?? [])))
  const result: Record<string, Tag> = {}
  for (const id of new Set([...Object.keys(localTags), ...Object.keys(remoteTags)])) {
    const l = localTags[id]
    const r = remoteTags[id]
    if (l && r) result[id] = pickNode(l, r, baseTags[id])
    else if (!baseTags[id] || used.has(id)) result[id] = l ?? r
  }
  return result
}

/**
 * 合併本機與雲端的檔案：兩邊都有的畫布逐一合併；只有一邊有的畫布，
 * 上次同步時沒有就是新增（保留），有就是另一邊刪除（這邊改過才保留）。
 * 順序依本機，雲端新增的畫布補在後面
 */
export function mergeFile(base: MindFile | undefined, local: MindFile, remote: MindFile): MindFile {
  const byId = (file: MindFile | undefined) => new Map((file?.canvases ?? []).map((canvas) => [canvas.id, canvas]))
  const baseCanvases = byId(base)
  const remoteCanvases = byId(remote)
  const localIds = new Set(local.canvases.map((canvas) => canvas.id))
  const canvases: Canvas[] = []
  const keepOneSide = (canvas: Canvas) => {
    const b = baseCanvases.get(canvas.id)
    if (!b || canvas.updatedAt !== b.updatedAt) canvases.push(canvas)
  }
  for (const canvas of local.canvases) {
    const r = remoteCanvases.get(canvas.id)
    if (r) canvases.push(mergeCanvas(baseCanvases.get(canvas.id), canvas, r))
    else keepOneSide(canvas)
  }
  for (const canvas of remote.canvases) if (!localIds.has(canvas.id)) keepOneSide(canvas)

  const mergedCanvases = canvases.length > 0 ? canvases : local.canvases
  const merged: MindFile = {
    ...local,
    title: pickField(local, remote, base, (file) => file.title),
    canvases: mergedCanvases,
    createdAt: Math.min(local.createdAt, remote.createdAt),
    updatedAt: Math.max(local.updatedAt, remote.updatedAt),
  }
  delete merged.tags
  delete merged.tagTypes
  delete merged.defaultTagType
  delete merged.folderId
  delete merged.pinned
  delete merged.organizedAt
  const { folderId, pinned, organizedAt } = mergeOrganization(base, local, remote)
  if (folderId !== undefined) merged.folderId = folderId
  if (pinned) merged.pinned = true
  if (organizedAt !== undefined) merged.organizedAt = organizedAt
  const tags = mergeTags(base, local, remote, mergedCanvases)
  if (Object.keys(tags).length > 0) merged.tags = tags
  Object.assign(merged, mergeTagTypes(base, local, remote))
  return clearMissingTagTypes(merged)
}

/** 依鍵排序後序列化，忽略 undefined 欄位與鍵的順序 */
function stable(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(stable)
  if (value === null || typeof value !== 'object') return value
  return Object.fromEntries(
    Object.keys(value)
      .sort()
      .filter((key) => (value as Record<string, unknown>)[key] !== undefined)
      .map((key) => [key, stable((value as Record<string, unknown>)[key])]),
  )
}

/** 兩個項目的內容是否相同（不比最外層的修改時間，不論欄位順序） */
export function sameContent(a: unknown, b: unknown): boolean {
  if (a === b) return true
  if (a === undefined || b === undefined) return false
  const content = (value: unknown) => JSON.stringify(stable({ ...(value as object), updatedAt: undefined }))
  return content(a) === content(b)
}

/** 兩份檔案內容是否相同（不論欄位順序） */
export function sameFile(a: MindFile, b: MindFile): boolean {
  return JSON.stringify(stable(a)) === JSON.stringify(stable(b))
}
