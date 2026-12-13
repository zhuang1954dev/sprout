import { describe, expect, it } from 'vitest'
import { DEFAULT_ANIMATION, clampAnimationMs, parseAnimation, updateAnimation } from './animation'

describe('animation', () => {
  it('預設為開、延遲 0ms、時間 200ms', () => {
    expect(DEFAULT_ANIMATION).toMatchObject({ enabled: true, delayMs: 0, durationMs: 200 })
  })

  it('clampAnimationMs：限制在 0～2000 並取整數', () => {
    expect(clampAnimationMs(-5)).toBe(0)
    expect(clampAnimationMs(5000)).toBe(2000)
    expect(clampAnimationMs(150.6)).toBe(151)
    expect(clampAnimationMs(Number.NaN)).toBeUndefined()
  })

  it('updateAnimation：修改後更新時間，超出範圍的值被限制', () => {
    const next = updateAnimation(DEFAULT_ANIMATION, { enabled: false, delayMs: 3000 }, 10)
    expect(next).toEqual({ enabled: false, delayMs: 2000, durationMs: 200, updatedAt: 10 })
  })

  it('updateAnimation：沒有變化或數字不合法時不變', () => {
    expect(updateAnimation(DEFAULT_ANIMATION, { durationMs: 200 }, 10)).toBe(DEFAULT_ANIMATION)
    expect(updateAnimation(DEFAULT_ANIMATION, { durationMs: Number.NaN }, 10)).toBe(DEFAULT_ANIMATION)
  })

  it('parseAnimation：合法資料通過，欄位錯誤或超出範圍回傳 undefined', () => {
    const ok = { enabled: false, delayMs: 100, durationMs: 300, updatedAt: 5 }
    expect(parseAnimation(ok)).toEqual(ok)
    expect(parseAnimation({ ...ok, enabled: 'yes' })).toBeUndefined()
    expect(parseAnimation({ ...ok, durationMs: 2001 })).toBeUndefined()
    expect(parseAnimation({ ...ok, delayMs: -1 })).toBeUndefined()
    expect(parseAnimation({ ...ok, updatedAt: 'x' })).toBeUndefined()
    expect(parseAnimation(null)).toBeUndefined()
  })
})
