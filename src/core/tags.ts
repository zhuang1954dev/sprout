import { isColor } from './color'
import { createId } from './id'
import type { Canvas, MindFile, MindNode, Tag, TagTypeStyle } from './model'
import type { Palette } from './palette'
import { DEFAULT_PALETTE } from './palette'
import type { TagSource } from './tagTypes'
import { findTagTypeByName, tagTypesOf, typeOfTag } from './tagTypes'

export const MAX_TAG_NAME_LENGTH = 20
export const MAX_NODE_TAGS = 10
export const MAX_FILE_TAGS = 300

/** 標籤顏色不正確時改用的顏色：預設深色色票的第 2 色 */
export const DEFAULT_TAG_COLOR = DEFAULT_PALETTE.dark[1]

/** 複製的分支或 Markdown 中的標籤：以名稱表示，Markdown 沒有顏色 */
export interface ClipTag {
  name: string
  color?: string
  /** 所屬類型的名稱；沒有時用目的檔案的預設類型 */
  type?: string
}

/** 新標籤依序使用深色色票的第 2～7 色 */
export function newTagColors(palette: Palette): string[] {
  return palette.dark.slice(1, 7)
}

export function tagsOf(file: Pick<MindFile, 'tags'>): Record<string, Tag> {
  return file.tags ?? {}
}

/** 整理標籤名稱：去掉前後空白；空白、含空白或超過 20 個字時為 null */
export function normalizeTagName(name: string): string | null {
  const trimmed = name.trim()
  if (!trimmed || /\s/.test(trimmed) || [...trimmed].length > MAX_TAG_NAME_LENGTH) return null
  return trimmed
}

/** 名稱相同（不分大小寫）的標籤 */
export function findTagByName(file: MindFile, name: string): Tag | undefined {
  const key = name.toLocaleLowerCase()
  return Object.values(tagsOf(file)).find((tag) => tag.name.toLocaleLowerCase() === key)
}

/** 輸入這個名稱會新增標籤，但檔案的標籤已滿 300 個 */
export function exceedsTagLimit(file: MindFile, name: string): boolean {
  const normalized = normalizeTagName(name)
  return normalized !== null && !findTagByName(file, normalized) && Object.keys(tagsOf(file)).length >= MAX_FILE_TAGS
}

/** 新標籤的顏色：依序使用 colors，用完從頭開始 */
export function nextTagColor(file: MindFile, colors: readonly string[]): string {
  return colors[Object.keys(tagsOf(file)).length % colors.length]
}

/** 節點貼著的標籤（依加入順序）；清單中已不存在的略過 */
export function nodeTags(all: Record<string, Tag> | undefined, node: MindNode): Tag[] {
  return (node.tags ?? []).flatMap((id) => (all?.[id] ? [all[id]] : []))
}

/** 節點的標籤與所屬類型的樣式（依加入順序） */
export function styledNodeTags(file: TagSource, node: MindNode): { tag: Tag; style: TagTypeStyle }[] {
  return nodeTags(file.tags, node).map((tag) => ({ tag, style: typeOfTag(file, tag).style }))
}

/** 節點的標籤改以名稱、顏色與類型名稱表示（複製用）；typeName 回傳標籤所屬類型的名稱 */
export function clipTagsOf(all: Record<string, Tag> | undefined, node: MindNode, typeName?: (tag: Tag) => string): ClipTag[] {
  return nodeTags(all, node).map((tag) => (typeName ? { name: tag.name, color: tag.color, type: typeName(tag) } : { name: tag.name, color: tag.color }))
}

/**
 * 依名稱（不分大小寫）對應到檔案的標籤：已存在時沿用（含顏色），沒有就新增；
 * 新增的顏色用 ClipTag 的顏色，沒有或不正確時依序使用 colors；
 * 新增的類型依 ClipTag 的類型名稱對應（不分大小寫），沒有同名類型時用預設類型。名稱不正確的略過。
 * 回傳新檔案與「名稱 → 標籤 ID」的查詢
 */
export function resolveTags(
  file: MindFile,
  clips: ClipTag[],
  colors: readonly string[],
  now: number = Date.now(),
): { file: MindFile; idOf: (name: string) => string | undefined } {
  const tags = { ...tagsOf(file) }
  const byName = new Map(Object.values(tags).map((tag) => [tag.name.toLocaleLowerCase(), tag.id]))
  let added = false
  for (const clip of clips) {
    const name = normalizeTagName(clip.name)
    if (!name || byName.has(name.toLocaleLowerCase())) continue
    const color = clip.color && isColor(clip.color) ? clip.color : colors[Object.keys(tags).length % colors.length]
    const tag: Tag = { id: createId(), name, color, updatedAt: now }
    const type = clip.type === undefined ? undefined : findTagTypeByName(file, clip.type)
    if (type) tag.typeId = type.id
    tags[tag.id] = tag
    byName.set(name.toLocaleLowerCase(), tag.id)
    added = true
  }
  const idOf = (name: string) => {
    const normalized = normalizeTagName(name)
    return normalized ? byName.get(normalized.toLocaleLowerCase()) : undefined
  }
  return { file: added ? withTags(file, tags, now) : file, idOf }
}

/** ClipTag 轉為標籤 ID：不重複、最多 10 個，對應不到的略過 */
export function clipTagIds(clips: ClipTag[] | undefined, idOf: (name: string) => string | undefined): string[] {
  const ids = new Set<string>()
  for (const clip of clips ?? []) {
    const id = idOf(clip.name)
    if (id && ids.size < MAX_NODE_TAGS) ids.add(id)
  }
  return [...ids]
}

/** 不正確的標籤顏色改為 DEFAULT_TAG_COLOR；都正確時回傳原檔案 */
export function sanitizeTags(file: MindFile): MindFile {
  const tags = tagsOf(file)
  if (Object.values(tags).every((tag) => isColor(tag.color))) return file
  return {
    ...file,
    tags: Object.fromEntries(
      Object.entries(tags).map(([id, tag]) => [id, isColor(tag.color) ? tag : { ...tag, color: DEFAULT_TAG_COLOR }]),
    ),
  }
}

/** 依名稱排序的標籤清單 */
export function sortedTags(file: Pick<MindFile, 'tags'>): Tag[] {
  return Object.values(tagsOf(file)).sort((a, b) => a.name.localeCompare(b.name))
}

function withTags(file: MindFile, tags: Record<string, Tag>, now: number): MindFile {
  const next = { ...file, updatedAt: now }
  if (Object.keys(tags).length > 0) next.tags = tags
  else delete next.tags
  return next
}

function withNodeTags(node: MindNode, tags: string[], now: number): MindNode {
  const next = { ...node, updatedAt: now }
  if (tags.length > 0) next.tags = tags
  else delete next.tags
  return next
}

/** 每個畫布中貼著標籤的節點改用 map 的結果；沒有節點改變的畫布維持原樣 */
function mapNodeTags(file: MindFile, map: (tags: string[]) => string[], now: number): MindFile {
  const canvases = file.canvases.map((canvas): Canvas => {
    let nodes: Record<string, MindNode> | null = null
    for (const node of Object.values(canvas.nodes)) {
      if (!node.tags) continue
      const next = map(node.tags)
      if (next.length === node.tags.length && next.every((id, i) => id === node.tags![i])) continue
      nodes ??= { ...canvas.nodes }
      nodes[node.id] = withNodeTags(node, next, now)
    }
    return nodes ? { ...canvas, nodes, updatedAt: now } : canvas
  })
  return { ...file, canvases }
}

/** 替節點貼上或撕下標籤；節點不存在、標籤不存在、已是該狀態或已滿 10 個時回傳原檔案 */
export function setNodeTag(file: MindFile, canvasId: string, nodeId: string, tagId: string, on: boolean, now: number = Date.now()): MindFile {
  const canvas = file.canvases.find((c) => c.id === canvasId)
  const node = canvas?.nodes[nodeId]
  if (!canvas || !node || !tagsOf(file)[tagId]) return file
  const current = node.tags ?? []
  if (current.includes(tagId) === on) return file
  if (on && current.length >= MAX_NODE_TAGS) return file
  const tags = on ? [...current, tagId] : current.filter((id) => id !== tagId)
  const nextCanvas = { ...canvas, nodes: { ...canvas.nodes, [nodeId]: withNodeTags(node, tags, now) }, updatedAt: now }
  return { ...file, canvases: file.canvases.map((c) => (c.id === canvasId ? nextCanvas : c)), updatedAt: now }
}

/**
 * 以名稱替節點加上標籤：同名（不分大小寫）的標籤已存在時使用它，否則以 color 新增
 * 名稱不正確、無法貼上，或要新增但檔案已有 300 個標籤時回傳原檔案
 */
export function addTagByName(
  file: MindFile,
  canvasId: string,
  nodeId: string,
  name: string,
  color: string,
  now: number = Date.now(),
): MindFile {
  const normalized = normalizeTagName(name)
  const node = file.canvases.find((c) => c.id === canvasId)?.nodes[nodeId]
  if (!normalized || !node || (node.tags?.length ?? 0) >= MAX_NODE_TAGS) return file
  const existing = findTagByName(file, normalized)
  if (existing) return setNodeTag(file, canvasId, nodeId, existing.id, true, now)
  if (exceedsTagLimit(file, normalized)) return file
  const tag: Tag = { id: createId(), name: normalized, color, updatedAt: now }
  return setNodeTag(withTags(file, { ...tagsOf(file), [tag.id]: tag }, now), canvasId, nodeId, tag.id, true, now)
}

/** 新增屬於指定類型的標籤，不貼在節點上；名稱不正確、已有同名標籤或已有 300 個標籤時回傳原檔案 */
export function createTag(file: MindFile, name: string, typeId: string, color: string, now: number = Date.now()): MindFile {
  const normalized = normalizeTagName(name)
  if (!normalized || !tagTypesOf(file)[typeId] || findTagByName(file, normalized) || exceedsTagLimit(file, normalized)) return file
  const tag: Tag = { id: createId(), name: normalized, color, typeId, updatedAt: now }
  return withTags(file, { ...tagsOf(file), [tag.id]: tag }, now)
}

/**
 * 改名：名稱不正確或沒有改變時回傳原檔案
 * 新名稱已被其他標籤使用時合併成該標籤（保留它的顏色），原本的節點改貼該標籤
 */
export function renameTag(file: MindFile, tagId: string, name: string, now: number = Date.now()): MindFile {
  const tag = tagsOf(file)[tagId]
  const normalized = normalizeTagName(name)
  if (!tag || !normalized || normalized === tag.name) return file
  const other = findTagByName(file, normalized)
  if (other && other.id !== tagId) {
    const tags = { ...tagsOf(file) }
    delete tags[tagId]
    const merged = mapNodeTags(file, (ids) => [...new Set(ids.map((id) => (id === tagId ? other.id : id)))], now)
    return withTags(merged, tags, now)
  }
  return withTags(file, { ...tagsOf(file), [tagId]: { ...tag, name: normalized, updatedAt: now } }, now)
}

/** 改顏色；顏色不正確或沒有改變時回傳原檔案 */
export function recolorTag(file: MindFile, tagId: string, color: string, now: number = Date.now()): MindFile {
  const tag = tagsOf(file)[tagId]
  if (!tag || !isColor(color) || tag.color === color) return file
  return withTags(file, { ...tagsOf(file), [tagId]: { ...tag, color, updatedAt: now } }, now)
}

/** 刪除標籤，所有畫布中的節點一併撕下 */
export function deleteTag(file: MindFile, tagId: string, now: number = Date.now()): MindFile {
  if (!tagsOf(file)[tagId]) return file
  const tags = { ...tagsOf(file) }
  delete tags[tagId]
  return withTags(
    mapNodeTags(file, (ids) => ids.filter((id) => id !== tagId), now),
    tags,
    now,
  )
}
