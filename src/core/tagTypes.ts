import { createId } from './id'
import type { BorderStyle, BorderWidth, MindFile, Tag, TagAlign, TagPlacement, TagShape, TagType, TagTypeStyle } from './model'
import { FONT_SIZES } from './nodeStyle'

export const MAX_TAG_TYPE_NAME_LENGTH = 20

/** 預設類型「一般」的 ID：檔案沒有類型清單時只有它 */
export const GENERAL_TAG_TYPE_ID = 'general'

/** 「一般」的樣式：節點內下方、靠左、圓角、無框線、填色 */
export const GENERAL_TAG_STYLE: TagTypeStyle = {
  placement: 'inside-bottom',
  align: 'start',
  shape: 'rounded',
  borderWidth: 0,
  borderStyle: 'solid',
  fill: true,
  fontSize: 12,
}

export const GENERAL_TAG_TYPE: TagType = { id: GENERAL_TAG_TYPE_ID, name: '一般', style: GENERAL_TAG_STYLE, updatedAt: 0 }

export const TAG_PLACEMENTS: readonly TagPlacement[] = [
  'inside-top',
  'inside-bottom',
  'inside-left',
  'inside-right',
  'outside-top',
  'outside-bottom',
  'outside-left',
  'outside-right',
  'border-top',
  'border-bottom',
]
export const TAG_ALIGNS: readonly TagAlign[] = ['start', 'center', 'end']
export const TAG_SHAPES: readonly TagShape[] = ['node', 'rounded', 'rect', 'ellipse', 'underline']
const BORDER_WIDTHS: readonly BorderWidth[] = [0, 1, 2, 3]
const BORDER_STYLES: readonly BorderStyle[] = ['solid', 'dashed', 'dotted']

/** 決定標籤外觀的檔案欄位 */
export type TagSource = Pick<MindFile, 'tags' | 'tagTypes' | 'defaultTagType'>

/** 檔案的類型清單；沒有時只有「一般」 */
export function tagTypesOf(file: TagSource): Record<string, TagType> {
  return file.tagTypes && Object.keys(file.tagTypes).length > 0 ? file.tagTypes : { [GENERAL_TAG_TYPE_ID]: GENERAL_TAG_TYPE }
}

/** 依名稱排序的類型清單 */
export function sortedTagTypes(file: TagSource): TagType[] {
  return Object.values(tagTypesOf(file)).sort((a, b) => a.name.localeCompare(b.name))
}

/** 預設類型的 ID：指定的類型不存在時，有「一般」用「一般」，否則用名稱排序第一個 */
export function defaultTagTypeId(file: TagSource): string {
  const types = tagTypesOf(file)
  const id = file.defaultTagType?.id
  if (id !== undefined && types[id]) return id
  if (types[GENERAL_TAG_TYPE_ID]) return GENERAL_TAG_TYPE_ID
  return sortedTagTypes(file)[0].id
}

/** 標籤所屬的類型；沒有指定或已不存在時為預設類型 */
export function typeOfTag(file: TagSource, tag: Tag): TagType {
  const types = tagTypesOf(file)
  return (tag.typeId !== undefined && types[tag.typeId]) || types[defaultTagTypeId(file)]
}

/** 整理類型名稱：去掉前後空白；空白或超過 20 個字時為 null */
export function normalizeTagTypeName(name: string): string | null {
  const trimmed = name.trim()
  if (!trimmed || [...trimmed].length > MAX_TAG_TYPE_NAME_LENGTH) return null
  return trimmed
}

/** 名稱相同（不分大小寫）的類型 */
export function findTagTypeByName(file: MindFile, name: string): TagType | undefined {
  const key = name.trim().toLocaleLowerCase()
  return Object.values(tagTypesOf(file)).find((type) => type.name.toLocaleLowerCase() === key)
}

export type TagTypeNameError = 'blank' | 'duplicate'

/** 類型名稱不能使用的原因；typeId 為改名的類型，和自己同名不算重複 */
export function tagTypeNameError(file: MindFile, name: string, typeId?: string): TagTypeNameError | null {
  if (!normalizeTagTypeName(name)) return 'blank'
  const other = findTagTypeByName(file, name)
  return other && other.id !== typeId ? 'duplicate' : null
}

/** 不合法的樣式欄位改用「一般」的值 */
export function sanitizeTagTypeStyle(raw: unknown): TagTypeStyle {
  const value = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>
  const pick = <T>(list: readonly T[], key: keyof TagTypeStyle): T =>
    list.includes(value[key] as T) ? (value[key] as T) : (GENERAL_TAG_STYLE[key] as T)
  return {
    placement: pick(TAG_PLACEMENTS, 'placement'),
    align: pick(TAG_ALIGNS, 'align'),
    shape: pick(TAG_SHAPES, 'shape'),
    borderWidth: pick(BORDER_WIDTHS, 'borderWidth'),
    borderStyle: pick(BORDER_STYLES, 'borderStyle'),
    fill: typeof value.fill === 'boolean' ? value.fill : GENERAL_TAG_STYLE.fill,
    fontSize: pick(FONT_SIZES, 'fontSize'),
  }
}

function withTagTypes(file: MindFile, types: Record<string, TagType>, now: number): MindFile {
  return { ...file, tagTypes: types, updatedAt: now }
}

/** 新增類型（樣式同「一般」）；名稱不正確或重複時回傳 null */
export function addTagType(file: MindFile, name: string, now: number = Date.now()): { file: MindFile; id: string } | null {
  const normalized = normalizeTagTypeName(name)
  if (!normalized || findTagTypeByName(file, normalized)) return null
  const type: TagType = { id: createId(), name: normalized, style: GENERAL_TAG_STYLE, updatedAt: now }
  return { file: withTagTypes(file, { ...tagTypesOf(file), [type.id]: type }, now), id: type.id }
}

/** 改名；名稱不正確、沒有改變或和其他類型重複時回傳原檔案 */
export function renameTagType(file: MindFile, typeId: string, name: string, now: number = Date.now()): MindFile {
  const type = tagTypesOf(file)[typeId]
  const normalized = normalizeTagTypeName(name)
  if (!type || !normalized || normalized === type.name) return file
  const other = findTagTypeByName(file, normalized)
  if (other && other.id !== typeId) return file
  return withTagTypes(file, { ...tagTypesOf(file), [typeId]: { ...type, name: normalized, updatedAt: now } }, now)
}

/** 改樣式；沒有改變時回傳原檔案 */
export function setTagTypeStyle(file: MindFile, typeId: string, patch: Partial<TagTypeStyle>, now: number = Date.now()): MindFile {
  const type = tagTypesOf(file)[typeId]
  if (!type) return file
  const style = sanitizeTagTypeStyle({ ...type.style, ...patch })
  if ((Object.keys(style) as (keyof TagTypeStyle)[]).every((key) => style[key] === type.style[key])) return file
  return withTagTypes(file, { ...tagTypesOf(file), [typeId]: { ...type, style, updatedAt: now } }, now)
}

/** 指定預設類型；類型不存在或已是預設時回傳原檔案 */
export function setDefaultTagType(file: MindFile, typeId: string, now: number = Date.now()): MindFile {
  if (!tagTypesOf(file)[typeId] || defaultTagTypeId(file) === typeId) return file
  return { ...file, tagTypes: tagTypesOf(file), defaultTagType: { id: typeId, updatedAt: now }, updatedAt: now }
}

/** 刪除類型，屬於它的標籤改成預設類型；預設類型不能刪除 */
export function deleteTagType(file: MindFile, typeId: string, now: number = Date.now()): MindFile {
  const types = { ...tagTypesOf(file) }
  if (!types[typeId] || defaultTagTypeId(file) === typeId) return file
  delete types[typeId]
  const next = withTagTypes(file, types, now)
  if (!file.tags) return next
  const tags = Object.fromEntries(
    Object.entries(file.tags).map(([id, tag]) => [id, tag.typeId === typeId ? withoutType(tag, now) : tag]),
  )
  return { ...next, tags }
}

function withoutType(tag: Tag, now: number): Tag {
  const next = { ...tag, updatedAt: now }
  delete next.typeId
  return next
}

/** 改變標籤的類型；類型不存在或沒有改變時回傳原檔案 */
export function setTagType(file: MindFile, tagId: string, typeId: string, now: number = Date.now()): MindFile {
  const tag = file.tags?.[tagId]
  if (!tag || !tagTypesOf(file)[typeId] || typeOfTag(file, tag).id === typeId) return file
  return { ...file, tags: { ...file.tags, [tagId]: { ...tag, typeId, updatedAt: now } }, updatedAt: now }
}

interface Versioned {
  updatedAt: number
}

function pick<T extends Versioned>(local: T, remote: T, base: T | undefined): T {
  if (base) {
    if (local.updatedAt === base.updatedAt) return remote
    if (remote.updatedAt === base.updatedAt) return local
  }
  return remote.updatedAt > local.updatedAt ? remote : local
}

/**
 * 合併類型清單與預設類型：類型一個一個比對，兩邊都有時只有一邊改過取那邊、都改過取較晚者；
 * 只有一邊有時，上次同步時沒有就是新增（保留），有就是另一邊刪除（這邊改過才保留）；預設類型的指定取較晚者
 */
export function mergeTagTypes(
  base: MindFile | undefined,
  local: MindFile,
  remote: MindFile,
): Pick<MindFile, 'tagTypes' | 'defaultTagType'> {
  const baseTypes = base ? tagTypesOf(base) : {}
  const localTypes = tagTypesOf(local)
  const remoteTypes = tagTypesOf(remote)
  const types: Record<string, TagType> = {}
  for (const id of new Set([...Object.keys(localTypes), ...Object.keys(remoteTypes)])) {
    const l = localTypes[id]
    const r = remoteTypes[id]
    if (l && r) types[id] = pick(l, r, baseTypes[id])
    else {
      const type = l ?? r
      if (!baseTypes[id] || type.updatedAt !== baseTypes[id].updatedAt) types[id] = type
    }
  }
  const result: Pick<MindFile, 'tagTypes' | 'defaultTagType'> = {}
  if (local.tagTypes || remote.tagTypes) result.tagTypes = Object.keys(types).length > 0 ? types : { [GENERAL_TAG_TYPE_ID]: GENERAL_TAG_TYPE }
  const l = local.defaultTagType
  const r = remote.defaultTagType
  const chosen = l && r ? (r.updatedAt > l.updatedAt ? r : l) : (l ?? r)
  if (chosen) result.defaultTagType = chosen
  return result
}

/** 匯入時：不合法的類型樣式改用「一般」的值，類型已不存在的標籤改用預設類型 */
export function sanitizeTagTypes(file: MindFile): MindFile {
  if (!file.tagTypes) return clearMissingTagTypes(file)
  const tagTypes = Object.fromEntries(
    Object.entries(file.tagTypes).map(([id, type]) => [id, { ...type, style: sanitizeTagTypeStyle(type.style) }]),
  )
  return clearMissingTagTypes({ ...file, tagTypes })
}

/** 類型已不存在的標籤改用預設類型（移除 typeId）；都存在時回傳原檔案 */
export function clearMissingTagTypes(file: MindFile): MindFile {
  const types = tagTypesOf(file)
  const tags = file.tags ?? {}
  if (Object.values(tags).every((tag) => tag.typeId === undefined || types[tag.typeId])) return file
  return {
    ...file,
    tags: Object.fromEntries(
      Object.entries(tags).map(([id, tag]) => {
        if (tag.typeId === undefined || types[tag.typeId]) return [id, tag]
        const next = { ...tag }
        delete next.typeId
        return [id, next]
      }),
    ),
  }
}
