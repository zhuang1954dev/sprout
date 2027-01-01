import { EDIT_LOCKS } from './model'
import type { EditLock } from './model'

/** 聚焦節點時的畫面移動：置中、超出畫面才移動（移到剛好看得到）、不移動 */
export type FocusMove = 'center' | 'visible' | 'none'

export const FOCUS_MOVES: readonly FocusMove[] = ['center', 'visible', 'none']

/** 進入編輯時的輸入焦點：編輯面板或節點（只用於桌面） */
export type EditFocus = 'panel' | 'node'

export const EDIT_FOCUSES: readonly EditFocus[] = ['panel', 'node']

/** 換行自動編號的編輯器：節點、編輯面板、備註、關聯線標籤 */
export type AutoNumberEditor = 'node' | 'editPanel' | 'note' | 'relationLabel'

export const AUTO_NUMBER_EDITORS: readonly AutoNumberEditor[] = ['node', 'editPanel', 'note', 'relationLabel']

/** 各編輯器是否在換行時自動編號 */
export type AutoNumberSettings = Record<AutoNumberEditor, boolean>

/** 動畫與聚焦設定：動畫開關、延遲與時間（毫秒）、聚焦的畫面移動、進入編輯的縮放；跟著帳號跨裝置同步 */
export interface AnimationSettings {
  enabled: boolean
  delayMs: number
  durationMs: number
  focusMove: FocusMove
  /** 進入編輯時是否套用 editScalePercent */
  editScaleEnabled: boolean
  /** 進入編輯的縮放比例（%） */
  editScalePercent: number
  /** 進入編輯時的輸入焦點 */
  editFocus: EditFocus
  /** 換行自動編號 */
  autoNumber: AutoNumberSettings
  /** 全域的「編輯時節點置中」；畫布自己的設定優先 */
  editLock: EditLock
  updatedAt: number
}

export const MIN_EDIT_SCALE_PERCENT = 20
export const MAX_EDIT_SCALE_PERCENT = 300

export const MIN_ANIMATION_MS = 0
export const MAX_ANIMATION_MS = 2000

export const DEFAULT_ANIMATION: AnimationSettings = {
  enabled: true,
  delayMs: 0,
  durationMs: 200,
  focusMove: 'visible',
  editScaleEnabled: true,
  editScalePercent: 100,
  editFocus: 'panel',
  autoNumber: { node: true, editPanel: true, note: true, relationLabel: true },
  editLock: 'none',
  updatedAt: 0,
}

/** 取整數並限制在 0～2000ms；不是數字時回傳 undefined */
export function clampAnimationMs(value: number): number | undefined {
  if (!Number.isFinite(value)) return undefined
  return Math.min(MAX_ANIMATION_MS, Math.max(MIN_ANIMATION_MS, Math.round(value)))
}

/** 取整數並限制在 20～300%；不是數字時回傳 undefined */
export function clampEditScalePercent(value: number): number | undefined {
  if (!Number.isFinite(value)) return undefined
  return Math.min(MAX_EDIT_SCALE_PERCENT, Math.max(MIN_EDIT_SCALE_PERCENT, Math.round(value)))
}

export type AnimationPatch = Partial<
  Pick<AnimationSettings, 'enabled' | 'delayMs' | 'durationMs' | 'focusMove' | 'editScaleEnabled' | 'editScalePercent' | 'editFocus' | 'editLock'
  >
> & { autoNumber?: Partial<AutoNumberSettings> }

/** 套用修改；沒有實際變化或數字不合法時不變 */
export function updateAnimation(settings: AnimationSettings, patch: AnimationPatch, now: number): AnimationSettings {
  const next = { ...settings }
  if (patch.enabled !== undefined) next.enabled = patch.enabled
  if (patch.editScaleEnabled !== undefined) next.editScaleEnabled = patch.editScaleEnabled
  if (patch.focusMove !== undefined && FOCUS_MOVES.includes(patch.focusMove)) next.focusMove = patch.focusMove
  if (patch.editFocus !== undefined && EDIT_FOCUSES.includes(patch.editFocus)) next.editFocus = patch.editFocus
  if (patch.editLock !== undefined && EDIT_LOCKS.includes(patch.editLock)) next.editLock = patch.editLock
  if (patch.autoNumber !== undefined) {
    const autoNumber = { ...settings.autoNumber }
    for (const editor of AUTO_NUMBER_EDITORS) {
      const value = patch.autoNumber[editor]
      if (typeof value === 'boolean') autoNumber[editor] = value
    }
    next.autoNumber = autoNumber
  }
  for (const key of ['delayMs', 'durationMs'] as const) {
    const value = patch[key]
    if (value === undefined) continue
    const clamped = clampAnimationMs(value)
    if (clamped !== undefined) next[key] = clamped
  }
  if (patch.editScalePercent !== undefined) {
    const clamped = clampEditScalePercent(patch.editScalePercent)
    if (clamped !== undefined) next.editScalePercent = clamped
  }
  const { updatedAt: _before, ...before } = settings
  const { updatedAt: _after, ...after } = next
  if (JSON.stringify(before) === JSON.stringify(after)) return settings
  return { ...next, updatedAt: now }
}

/** 驗證外部資料（雲端、本機）；欄位型別不對或超出範圍就回傳 undefined */
export function parseAnimation(value: unknown): AnimationSettings | undefined {
  if (typeof value !== 'object' || value === null) return undefined
  const { enabled, delayMs, durationMs, focusMove, editScaleEnabled, editScalePercent, editFocus, autoNumber, editLock, updatedAt } = value as Record<
    string,
    unknown
  >
  if (typeof enabled !== 'boolean' || typeof editScaleEnabled !== 'boolean') return undefined
  if (typeof updatedAt !== 'number' || !Number.isFinite(updatedAt)) return undefined
  const inRange = (v: unknown, min: number, max: number): v is number =>
    typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max
  if (!inRange(delayMs, MIN_ANIMATION_MS, MAX_ANIMATION_MS) || !inRange(durationMs, MIN_ANIMATION_MS, MAX_ANIMATION_MS)) return undefined
  if (!inRange(editScalePercent, MIN_EDIT_SCALE_PERCENT, MAX_EDIT_SCALE_PERCENT)) return undefined
  if (!FOCUS_MOVES.some((m) => m === focusMove)) return undefined
  if (!EDIT_FOCUSES.some((f) => f === editFocus)) return undefined
  if (!EDIT_LOCKS.some((lock) => lock === editLock)) return undefined
  if (typeof autoNumber !== 'object' || autoNumber === null) return undefined
  const flags = autoNumber as Record<string, unknown>
  if (!AUTO_NUMBER_EDITORS.every((editor) => typeof flags[editor] === 'boolean')) return undefined
  return {
    enabled,
    delayMs,
    durationMs,
    focusMove: focusMove as FocusMove,
    editScaleEnabled,
    editScalePercent,
    editFocus: editFocus as EditFocus,
    editLock: editLock as EditLock,
    autoNumber: {
      node: flags.node as boolean,
      editPanel: flags.editPanel as boolean,
      note: flags.note as boolean,
      relationLabel: flags.relationLabel as boolean,
    },
    updatedAt,
  }
}
