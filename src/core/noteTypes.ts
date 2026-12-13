import { createId } from './id'
import type { NodeStyle } from './model'
import { mergeStyle, sanitizeStyle } from './nodeStyle'

export const MAX_NOTE_TYPE_NAME_LENGTH = 20

/** 備註類型：備註只記 ID，名稱與預設展開記在帳號的類型清單 */
export interface NoteType {
  id: string
  /** 去掉前後空白後不是空的，最多 20 個字；不分大小寫不重複 */
  name: string
  /** 這個類型的備註預設在畫布上展開 */
  expanded: boolean
  /** 這個類型的備註預設樣式（項目同節點樣式）；沒有設定的項目用備註框的預設外觀（淺灰底） */
  style: NodeStyle
}

/** 備註類型設定：跟著帳號跨裝置同步，整份以 updatedAt 較晚的為準 */
export interface NoteTypeSettings {
  /** 「無類型」：沒有類型或類型已不存在的備註 */
  untyped: { expanded: boolean; style: NodeStyle }
  /** 依顯示順序 */
  types: NoteType[]
  updatedAt: number
}

export const DEFAULT_NOTE_TYPE_SETTINGS: NoteTypeSettings = {
  untyped: { expanded: false, style: {} },
  types: [],
  updatedAt: 0,
}

/** 名稱不正確（空白或超過 20 個字）、名稱重複 */
export type NoteTypeNameError = 'invalid' | 'duplicate'

export type NoteTypeResult = { ok: true; settings: NoteTypeSettings } | { ok: false; reason: NoteTypeNameError }

/** 整理類型名稱：去掉前後空白；空白或超過 20 個字時為 null */
export function normalizeNoteTypeName(name: string): string | null {
  const trimmed = name.trim()
  if (!trimmed || [...trimmed].length > MAX_NOTE_TYPE_NAME_LENGTH) return null
  return trimmed
}

/** 備註記錄的類型 ID 對應的類型；沒有類型或類型已被刪除時為 undefined（無類型） */
export function noteTypeOf(settings: NoteTypeSettings, id: string | undefined): NoteType | undefined {
  return id === undefined ? undefined : settings.types.find((type) => type.id === id)
}

/** 類型的備註預設是否展開；沒有類型或類型已被刪除時依「無類型」 */
export function isNoteTypeExpanded(settings: NoteTypeSettings, id: string | undefined): boolean {
  return (noteTypeOf(settings, id) ?? settings.untyped).expanded
}

function checkName(settings: NoteTypeSettings, name: string, exceptId?: string): string | NoteTypeNameError {
  const normalized = normalizeNoteTypeName(name)
  if (normalized === null) return 'invalid'
  const key = normalized.toLocaleLowerCase()
  const taken = settings.types.some((type) => type.id !== exceptId && type.name.toLocaleLowerCase() === key)
  return taken ? 'duplicate' : normalized
}

/** 新增類型，加在最後；新類型預設不展開 */
export function addNoteType(settings: NoteTypeSettings, name: string, now: number, id: string = createId()): NoteTypeResult {
  const checked = checkName(settings, name)
  if (checked === 'invalid' || checked === 'duplicate') return { ok: false, reason: checked }
  return { ok: true, settings: { ...settings, types: [...settings.types, { id, name: checked, expanded: false, style: {} }], updatedAt: now } }
}

/** 類型改名；名稱沒有改變或類型不存在時回傳原設定 */
export function renameNoteType(settings: NoteTypeSettings, id: string, name: string, now: number): NoteTypeResult {
  const type = noteTypeOf(settings, id)
  if (!type) return { ok: true, settings }
  const checked = checkName(settings, name, id)
  if (checked === 'invalid' || checked === 'duplicate') return { ok: false, reason: checked }
  if (checked === type.name) return { ok: true, settings }
  return { ok: true, settings: updateType(settings, id, { name: checked }, now) }
}

/** 刪除類型；這個類型的備註之後視為無類型 */
export function removeNoteType(settings: NoteTypeSettings, id: string, now: number): NoteTypeSettings {
  if (!noteTypeOf(settings, id)) return settings
  return { ...settings, types: settings.types.filter((type) => type.id !== id), updatedAt: now }
}

/** 設定類型（id 為 null 時為無類型）的備註是否預設展開 */
export function setNoteTypeExpanded(settings: NoteTypeSettings, id: string | null, expanded: boolean, now: number): NoteTypeSettings {
  if (id === null) {
    if (settings.untyped.expanded === expanded) return settings
    return { ...settings, untyped: { ...settings.untyped, expanded }, updatedAt: now }
  }
  const type = noteTypeOf(settings, id)
  if (!type || type.expanded === expanded) return settings
  return updateType(settings, id, { expanded }, now)
}

/** 類型（沒有類型或類型已被刪除時為無類型）的預設樣式 */
export function noteTypeStyleOf(settings: NoteTypeSettings, id: string | undefined): NodeStyle {
  return (noteTypeOf(settings, id) ?? settings.untyped).style
}

/** 修改類型（id 為 null 時為無類型）的預設樣式；值為 undefined 的項目回到預設 */
export function setNoteTypeStyle(settings: NoteTypeSettings, id: string | null, patch: Partial<NodeStyle>, now: number): NoteTypeSettings {
  if (id === null) {
    const style = mergeStyle(settings.untyped.style, patch)
    if (style === settings.untyped.style) return settings
    return { ...settings, untyped: { ...settings.untyped, style }, updatedAt: now }
  }
  const type = noteTypeOf(settings, id)
  if (!type) return settings
  const style = mergeStyle(type.style, patch)
  return style === type.style ? settings : updateType(settings, id, { style }, now)
}

function updateType(settings: NoteTypeSettings, id: string, change: Partial<NoteType>, now: number): NoteTypeSettings {
  return { ...settings, types: settings.types.map((type) => (type.id === id ? { ...type, ...change } : type)), updatedAt: now }
}

/** 驗證外部資料（雲端、本機）；格式不正確時回傳 undefined，不正確或重複的類型略過 */
export function parseNoteTypeSettings(value: unknown): NoteTypeSettings | undefined {
  if (typeof value !== 'object' || value === null) return undefined
  const { untyped, types, updatedAt } = value as Record<string, unknown>
  if (typeof updatedAt !== 'number' || !Number.isFinite(updatedAt) || !Array.isArray(types)) return undefined
  if (typeof untyped !== 'object' || untyped === null) return undefined
  const untypedExpanded = (untyped as Record<string, unknown>).expanded
  if (typeof untypedExpanded !== 'boolean') return undefined
  const untypedStyle = sanitizeStyle((untyped as Record<string, unknown>).style)
  let settings: NoteTypeSettings = { untyped: { expanded: untypedExpanded, style: untypedStyle }, types: [], updatedAt }
  for (const item of types) {
    if (typeof item !== 'object' || item === null) continue
    const { id, name, expanded, style } = item as Record<string, unknown>
    if (typeof id !== 'string' || !id || typeof name !== 'string' || typeof expanded !== 'boolean') continue
    if (settings.types.some((type) => type.id === id)) continue
    const added = addNoteType(settings, name, updatedAt, id)
    if (added.ok) settings = setNoteTypeStyle(setNoteTypeExpanded(added.settings, id, expanded, updatedAt), id, sanitizeStyle(style), updatedAt)
  }
  return { ...settings, updatedAt }
}
