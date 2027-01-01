import { isNoteField, isSegment } from '../core/content'
import { remapCanvasLinks } from '../core/linkSyntax'
import { EDIT_LOCKS } from '../core/model'
import type { Canvas, MindFile, MindNode, NodeStyle, Relation, Segment } from '../core/model'
import { parseNodeWidth, parseNoteStyle, sanitizeStyle } from '../core/nodeStyle'
import type { NoteDisplay } from '../core/noteDisplay'
import { parseNoteDisplay } from '../core/noteDisplay'
import { isRelation, relationsOf, sanitizeRelation } from '../core/relations'
import { normalizeTagName, sanitizeTags } from '../core/tags'
import { normalizeTagTypeName, sanitizeTagTypes } from '../core/tagTypes'

export const EXPORT_FORMAT = 'sprout'
export const EXPORT_VERSION = 2

/** 匯出的 JSON：檔案本身與以 data URL 內嵌的圖片 */
export interface ExportedFile {
  format: typeof EXPORT_FORMAT
  version: number
  exportedAt: number
  file: MindFile
  /** 圖片 ID → data URL */
  assets: Record<string, string>
}

/** 檔案中用到的圖片 ID（含備註，不重複） */
export function imageAssetIds(file: MindFile): string[] {
  const ids = new Set<string>()
  const add = (segments: Segment[] = []) => {
    for (const segment of segments) if (segment.type === 'image') ids.add(segment.assetId)
  }
  for (const canvas of file.canvases) {
    for (const node of Object.values(canvas.nodes)) {
      add(node.content)
      add(node.note)
    }
    for (const relation of Object.values(relationsOf(canvas))) add(relation.note)
  }
  return [...ids]
}

export async function blobToDataUrl(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer())
  let binary = ''
  const CHUNK = 0x8000
  for (let i = 0; i < bytes.length; i += CHUNK) {
    binary += String.fromCharCode(...bytes.subarray(i, i + CHUNK))
  }
  return `data:${blob.type || 'application/octet-stream'};base64,${btoa(binary)}`
}

/** 組出匯出內容；讀不到的圖片不放入 */
export async function buildExport(
  file: MindFile,
  load: (assetId: string) => Promise<Blob | undefined>,
  now: number = Date.now(),
): Promise<ExportedFile> {
  const assets: Record<string, string> = {}
  for (const id of imageAssetIds(file)) {
    const blob = await load(id)
    if (blob) assets[id] = await blobToDataUrl(blob)
  }
  return { format: EXPORT_FORMAT, version: EXPORT_VERSION, exportedAt: now, file, assets }
}

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const isSafeId = (id: string) => !(id in Object.prototype)

function isNode(id: string, value: unknown): value is MindNode {
  return (
    isSafeId(id) &&
    isObject(value) &&
    value.id === id &&
    (value.parentId === null || typeof value.parentId === 'string') &&
    Array.isArray(value.children) &&
    value.children.every((child) => typeof child === 'string') &&
    Array.isArray(value.content) &&
    value.content.every(isSegment) &&
    typeof value.collapsed === 'boolean' &&
    isObject(value.style) &&
    isNoteField(value.note) &&
    (value.tags === undefined || (Array.isArray(value.tags) && value.tags.every((tag) => typeof tag === 'string' && isSafeId(tag)))) &&
    typeof value.updatedAt === 'number'
  )
}

/** 標籤清單：ID 不是程式保留名稱、與鍵相同，名稱合法；顏色只檢查是字串（不正確的由 sanitizeTags 改回預設） */
function isTagList(value: unknown): boolean {
  return (
    value === undefined ||
    (isObject(value) &&
      Object.entries(value).every(
        ([id, tag]) =>
          isSafeId(id) &&
          isObject(tag) &&
          tag.id === id &&
          typeof tag.name === 'string' &&
          normalizeTagName(tag.name) === tag.name &&
          typeof tag.color === 'string' &&
          (tag.typeId === undefined || (typeof tag.typeId === 'string' && isSafeId(tag.typeId))) &&
          typeof tag.updatedAt === 'number',
      ))
  )
}

/** 類型清單：ID 不是程式保留名稱、與鍵相同，名稱合法；樣式只檢查是物件（不合法的欄位由 sanitizeTagTypes 改回「一般」） */
function isTagTypeList(value: unknown): boolean {
  return (
    value === undefined ||
    (isObject(value) &&
      Object.entries(value).every(
        ([id, type]) =>
          isSafeId(id) &&
          isObject(type) &&
          type.id === id &&
          typeof type.name === 'string' &&
          normalizeTagTypeName(type.name) === type.name &&
          isObject(type.style) &&
          typeof type.updatedAt === 'number',
      ))
  )
}

const isDefaultTagType = (value: unknown) =>
  value === undefined || (isObject(value) && typeof value.id === 'string' && typeof value.updatedAt === 'number')

/** 每個節點都從根節點走得到、只出現一次，且父子關係一致 */
function isTree(nodes: Record<string, MindNode>, rootId: string): boolean {
  const root = nodes[rootId]
  if (!root || root.parentId !== null) return false
  const seen = new Set<string>()
  const stack = [root]
  while (stack.length > 0) {
    const node = stack.pop()!
    if (seen.has(node.id)) return false
    seen.add(node.id)
    for (const id of node.children) {
      if (nodes[id]?.parentId !== node.id) return false
      stack.push(nodes[id])
    }
  }
  return seen.size === Object.keys(nodes).length
}

function isCanvas(value: unknown): value is Canvas {
  if (!isObject(value) || !isObject(value.nodes)) return false
  const nodes = value.nodes
  return (
    typeof value.id === 'string' &&
    typeof value.title === 'string' &&
    typeof value.rootId === 'string' &&
    (value.layout === 'mindmap' || value.layout === 'logic') &&
    (value.editLock === undefined || EDIT_LOCKS.some((lock) => lock === value.editLock)) &&
    typeof value.updatedAt === 'number' &&
    Object.entries(nodes).every(([id, node]) => isNode(id, node)) &&
    isTree(nodes as Record<string, MindNode>, value.rootId) &&
    (value.relations === undefined ||
      (isObject(value.relations) && Object.entries(value.relations).every(([id, relation]) => isRelation(id, relation, nodes))))
  )
}

export function isMindFile(value: unknown): value is MindFile {
  if (!isObject(value) || !Array.isArray(value.canvases) || value.canvases.length === 0) return false
  const ids = value.canvases.map((canvas) => (isObject(canvas) ? canvas.id : undefined))
  return (
    typeof value.id === 'string' &&
    typeof value.title === 'string' &&
    typeof value.createdAt === 'number' &&
    typeof value.updatedAt === 'number' &&
    value.canvases.every(isCanvas) &&
    isTagList(value.tags) &&
    isTagTypeList(value.tagTypes) &&
    isDefaultTagType(value.defaultTagType) &&
    new Set(ids).size === ids.length
  )
}

/** 解析匯出的 JSON；格式不符時回傳 null */
export function parseExport(text: string): ExportedFile | null {
  let value: unknown
  try {
    value = JSON.parse(text)
  } catch {
    return null
  }
  if (!isObject(value) || value.format !== EXPORT_FORMAT || value.version !== EXPORT_VERSION) return null
  if (typeof value.exportedAt !== 'number' || !isMindFile(value.file) || !isObject(value.assets)) return null
  if (!Object.values(value.assets).every((url) => typeof url === 'string' && url.startsWith('data:'))) return null
  return value as unknown as ExportedFile
}

export interface ImportedFile {
  file: MindFile
  assets: { id: string; dataUrl: string }[]
}

/** 匯入時的新舊 ID 對照 */
interface IdMaps {
  canvases: Map<string, string>
  nodes: Map<string, string>
  assets: Map<string, string>
}

function renewSegment(segment: Segment, ids: IdMaps): Segment {
  if (segment.type === 'image' && ids.assets.has(segment.assetId)) return { ...segment, assetId: ids.assets.get(segment.assetId)! }
  if (segment.type === 'text') return { ...segment, text: remapCanvasLinks(segment.text, ids.canvases, ids.nodes) }
  return segment
}

/** 備註類型不在帳號的類型清單中（或沒有備註）時改為無類型；展開狀態與樣式只保留合法值 */
function keepNoteType(
  item: { note?: Segment[]; noteType?: string; noteDisplay?: NoteDisplay; noteStyle?: NodeStyle },
  noteTypeIds: ReadonlySet<string>,
) {
  if (!item.note || typeof item.noteType !== 'string' || !noteTypeIds.has(item.noteType)) delete item.noteType
  const noteDisplay = item.note ? parseNoteDisplay(item.noteDisplay) : undefined
  if (noteDisplay) item.noteDisplay = noteDisplay
  else delete item.noteDisplay
  const noteStyle = item.note ? parseNoteStyle(item.noteStyle) : undefined
  if (noteStyle) item.noteStyle = noteStyle
  else delete item.noteStyle
}

/** 畫布、節點與關聯線換新 ID，父子關係、關聯線兩端、圖片 ID 與畫布連結一併換掉 */
function renewCanvas(canvas: Canvas, ids: IdMaps, createId: () => string, noteTypeIds: ReadonlySet<string>): Canvas {
  const nodes: Record<string, MindNode> = {}
  for (const node of Object.values(canvas.nodes)) {
    const id = ids.nodes.get(node.id)!
    nodes[id] = {
      ...node,
      id,
      parentId: node.parentId === null ? null : ids.nodes.get(node.parentId)!,
      children: node.children.map((child) => ids.nodes.get(child)!),
      content: node.content.map((segment) => renewSegment(segment, ids)),
      style: sanitizeStyle(node.style),
    }
    if (node.note) nodes[id].note = node.note.map((segment) => renewSegment(segment, ids))
    const width = parseNodeWidth(node.width)
    if (width === undefined) delete nodes[id].width
    else nodes[id].width = width
    keepNoteType(nodes[id], noteTypeIds)
  }
  const renewed: Canvas = { ...canvas, id: ids.canvases.get(canvas.id)!, rootId: ids.nodes.get(canvas.rootId)!, nodes }
  delete renewed.relations
  const relations = Object.values(relationsOf(canvas)).map((relation): Relation => {
    const renewedRelation: Relation = {
      ...sanitizeRelation(relation),
      id: createId(),
      sourceId: ids.nodes.get(relation.sourceId)!,
      targetId: ids.nodes.get(relation.targetId)!,
    }
    if (relation.note) renewedRelation.note = relation.note.map((segment) => renewSegment(segment, ids))
    keepNoteType(renewedRelation, noteTypeIds)
    return renewedRelation
  })
  if (relations.length > 0) renewed.relations = Object.fromEntries(relations.map((relation) => [relation.id, relation]))
  return renewed
}

/**
 * 匯入為新檔案：檔案、畫布、節點與圖片換新 ID，內容不變；不帶入所屬資料夾與釘選；
 * 備註類型不在 noteTypeIds（帳號的類型清單）中時改為無類型
 */
export function prepareImport(
  data: ExportedFile,
  createId: () => string,
  now: number = Date.now(),
  noteTypeIds: ReadonlySet<string> = new Set(),
): ImportedFile {
  const assetIds = new Map<string, string>()
  const assets: ImportedFile['assets'] = []
  for (const [oldId, dataUrl] of Object.entries(data.assets)) {
    const id = createId()
    assetIds.set(oldId, id)
    assets.push({ id, dataUrl })
  }
  const ids: IdMaps = {
    canvases: new Map(data.file.canvases.map((canvas) => [canvas.id, createId()])),
    nodes: new Map(data.file.canvases.flatMap((canvas) => Object.keys(canvas.nodes).map((id) => [id, createId()]))),
    assets: assetIds,
  }
  const canvases = data.file.canvases.map((canvas) => renewCanvas(canvas, ids, createId, noteTypeIds))
  const file = sanitizeTagTypes(sanitizeTags({ ...data.file, id: createId(), canvases, updatedAt: now }))
  // 匯入的檔案不放資料夾、不釘選（資料夾 zip 匯入時另外設定）
  delete file.folderId
  delete file.pinned
  delete file.organizedAt
  return { file, assets }
}

export function dataUrlToBlob(dataUrl: string): Blob {
  const comma = dataUrl.indexOf(',')
  const header = dataUrl.slice(5, comma)
  const body = dataUrl.slice(comma + 1)
  const type = header.split(';')[0]
  if (!header.endsWith(';base64')) return new Blob([decodeURIComponent(body)], { type })
  const binary = atob(body)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
  return new Blob([bytes], { type })
}
