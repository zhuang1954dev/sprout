import { describe, expect, it } from 'vitest'
import { DEFAULT_ANIMATION, clampAnimationMs, clampEditScalePercent, parseAnimation, updateAnimation } from './animation'

describe('animation', () => {
  it('預設為開、延遲 0ms、時間 200ms', () => {
    expect(DEFAULT_ANIMATION).toMatchObject({ enabled: true, delayMs: 0, durationMs: 200 })
    expect(DEFAULT_ANIMATION).toMatchObject({ focusMove: 'visible', editScaleEnabled: true, editScalePercent: 100, editFocus: 'panel' })
  })

  it('clampAnimationMs：限制在 0～2000 並取整數', () => {
    expect(clampAnimationMs(-5)).toBe(0)
    expect(clampAnimationMs(5000)).toBe(2000)
    expect(clampAnimationMs(150.6)).toBe(151)
    expect(clampAnimationMs(Number.NaN)).toBeUndefined()
  })

  it('updateAnimation：修改後更新時間，超出範圍的值被限制', () => {
    const next = updateAnimation(DEFAULT_ANIMATION, { enabled: false, delayMs: 3000 }, 10)
    expect(next).toEqual({ ...DEFAULT_ANIMATION, enabled: false, delayMs: 2000, updatedAt: 10 })
  })

  it('updateAnimation：沒有變化或數字不合法時不變', () => {
    expect(updateAnimation(DEFAULT_ANIMATION, { durationMs: 200 }, 10)).toBe(DEFAULT_ANIMATION)
    expect(updateAnimation(DEFAULT_ANIMATION, { durationMs: Number.NaN }, 10)).toBe(DEFAULT_ANIMATION)
  })

  it('parseAnimation：合法資料通過，欄位錯誤或超出範圍回傳 undefined', () => {
    const ok = { enabled: false, delayMs: 100, durationMs: 300, focusMove: 'none', editScaleEnabled: false, editScalePercent: 150, editFocus: 'node', editLock: 'stay', autoNumber: { node: false, editPanel: true, note: true, relationLabel: false }, updatedAt: 5 }
    expect(parseAnimation(ok)).toEqual(ok)
    expect(parseAnimation({ ...ok, enabled: 'yes' })).toBeUndefined()
    expect(parseAnimation({ ...ok, durationMs: 2001 })).toBeUndefined()
    expect(parseAnimation({ ...ok, delayMs: -1 })).toBeUndefined()
    expect(parseAnimation({ ...ok, updatedAt: 'x' })).toBeUndefined()
    expect(parseAnimation({ ...ok, focusMove: 'left' })).toBeUndefined()
    expect(parseAnimation({ ...ok, editScalePercent: 301 })).toBeUndefined()
    expect(parseAnimation({ ...ok, editScalePercent: 19 })).toBeUndefined()
    expect(parseAnimation({ ...ok, editScaleEnabled: 1 })).toBeUndefined()
    expect(parseAnimation({ ...ok, editFocus: 'both' })).toBeUndefined()
    expect(parseAnimation({ ...ok, editFocus: undefined })).toBeUndefined()
    expect(parseAnimation({ ...ok, autoNumber: undefined })).toBeUndefined()
    expect(parseAnimation({ ...ok, autoNumber: { node: true, editPanel: true, note: true } })).toBeUndefined()
    expect(parseAnimation({ ...ok, autoNumber: { ...ok.autoNumber, note: 'yes' } })).toBeUndefined()
    expect(parseAnimation({ enabled: true, delayMs: 0, durationMs: 200, updatedAt: 1 })).toBeUndefined()
    expect(parseAnimation(null)).toBeUndefined()
  })

  it('clampEditScalePercent：限制在 20～300 並取整數', () => {
    expect(clampEditScalePercent(10)).toBe(20)
    expect(clampEditScalePercent(500)).toBe(300)
    expect(clampEditScalePercent(99.6)).toBe(100)
    expect(clampEditScalePercent(Number.NaN)).toBeUndefined()
  })

  it('updateAnimation：聚焦設定修改與限制', () => {
    const next = updateAnimation(DEFAULT_ANIMATION, { focusMove: 'center', editScaleEnabled: false, editScalePercent: 500 }, 7)
    expect(next).toMatchObject({ focusMove: 'center', editScaleEnabled: false, editScalePercent: 300, updatedAt: 7 })
    expect(updateAnimation(DEFAULT_ANIMATION, { focusMove: 'visible' }, 7)).toBe(DEFAULT_ANIMATION)
  })

  it('updateAnimation：進入編輯時的焦點修改，不合法的值不變', () => {
    expect(updateAnimation(DEFAULT_ANIMATION, { editFocus: 'node' }, 8)).toMatchObject({ editFocus: 'node', updatedAt: 8 })
    expect(updateAnimation(DEFAULT_ANIMATION, { editFocus: 'panel' }, 8)).toBe(DEFAULT_ANIMATION)
    expect(updateAnimation(DEFAULT_ANIMATION, { editFocus: 'x' as never }, 8)).toBe(DEFAULT_ANIMATION)
  })

  it('換行自動編號預設全部開啟，可以個別切換', () => {
    expect(DEFAULT_ANIMATION.autoNumber).toEqual({ node: true, editPanel: true, note: true, relationLabel: true })
    expect(updateAnimation(DEFAULT_ANIMATION, { autoNumber: { note: false } }, 9)).toMatchObject({
      autoNumber: { node: true, editPanel: true, note: false, relationLabel: true },
      updatedAt: 9,
    })
    expect(updateAnimation(DEFAULT_ANIMATION, { autoNumber: { note: true } }, 9)).toBe(DEFAULT_ANIMATION)
    expect(updateAnimation(DEFAULT_ANIMATION, { autoNumber: { node: 'x' as never } }, 9)).toBe(DEFAULT_ANIMATION)
  })
})
