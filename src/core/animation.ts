/** 動畫設定：開關、延遲與時間（毫秒），跟著帳號跨裝置同步 */
export interface AnimationSettings {
  enabled: boolean
  delayMs: number
  durationMs: number
  updatedAt: number
}

export const MIN_ANIMATION_MS = 0
export const MAX_ANIMATION_MS = 2000

export const DEFAULT_ANIMATION: AnimationSettings = {
  enabled: true,
  delayMs: 0,
  durationMs: 200,
  updatedAt: 0,
}

/** 取整數並限制在 0～2000ms；不是數字時回傳 undefined */
export function clampAnimationMs(value: number): number | undefined {
  if (!Number.isFinite(value)) return undefined
  return Math.min(MAX_ANIMATION_MS, Math.max(MIN_ANIMATION_MS, Math.round(value)))
}

export type AnimationPatch = Partial<Pick<AnimationSettings, 'enabled' | 'delayMs' | 'durationMs'>>

/** 套用修改；沒有實際變化或數字不合法時不變 */
export function updateAnimation(settings: AnimationSettings, patch: AnimationPatch, now: number): AnimationSettings {
  const next = { ...settings }
  if (patch.enabled !== undefined) next.enabled = patch.enabled
  for (const key of ['delayMs', 'durationMs'] as const) {
    const value = patch[key]
    if (value === undefined) continue
    const clamped = clampAnimationMs(value)
    if (clamped !== undefined) next[key] = clamped
  }
  if (next.enabled === settings.enabled && next.delayMs === settings.delayMs && next.durationMs === settings.durationMs) {
    return settings
  }
  return { ...next, updatedAt: now }
}

/** 驗證外部資料（雲端、本機）；欄位型別不對或超出範圍就回傳 undefined */
export function parseAnimation(value: unknown): AnimationSettings | undefined {
  if (typeof value !== 'object' || value === null) return undefined
  const { enabled, delayMs, durationMs, updatedAt } = value as Record<string, unknown>
  if (typeof enabled !== 'boolean') return undefined
  if (typeof updatedAt !== 'number' || !Number.isFinite(updatedAt)) return undefined
  const inRange = (v: unknown): v is number =>
    typeof v === 'number' && Number.isInteger(v) && v >= MIN_ANIMATION_MS && v <= MAX_ANIMATION_MS
  if (!inRange(delayMs) || !inRange(durationMs)) return undefined
  return { enabled, delayMs, durationMs, updatedAt }
}
