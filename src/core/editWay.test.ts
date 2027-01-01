import { describe, expect, it } from 'vitest'
import { describeEditWay, rememberedWay, resolveEditWay } from './editWay'

describe('editWay', () => {
  it('沒有選過時，電腦在右側、打字區在左結果在右，手機只有打字區', () => {
    expect(resolveEditWay({}, false)).toEqual({ position: 'right', mode: 'sideBySide' })
    expect(resolveEditWay({}, true)).toEqual({ position: 'right', mode: 'source' })
  })

  it('沿用選過的部分', () => {
    expect(resolveEditWay({ position: 'left' }, false)).toEqual({ position: 'left', mode: 'sideBySide' })
    expect(resolveEditWay({ position: 'bottom', mode: 'stacked' }, false)).toEqual({ position: 'bottom', mode: 'stacked' })
    expect(resolveEditWay({ mode: 'stacked' }, true).mode).toBe('stacked')
  })

  it('手機的「只有結果」只用在這次編輯，下次改回上一張可以打字的卡片', () => {
    const saved = { mode: 'stacked' } as const
    const next = rememberedWay(saved, { mode: 'render' }, true)
    expect(resolveEditWay(next, true, true).mode).toBe('render')
    expect(resolveEditWay(next, true).mode).toBe('stacked')
    expect(rememberedWay(saved, { mode: 'sideBySide' }, true).mode).toBe('sideBySide')
    expect(resolveEditWay({ mode: 'render' }, true).mode).toBe('source')
  })

  it('電腦的「只有結果」下次編輯沿用', () => {
    expect(resolveEditWay(rememberedWay({ mode: 'stacked' }, { mode: 'render' }, false), false).mode).toBe('render')
  })

  it('一行摘要：電腦寫位置與排列，手機只寫排列', () => {
    expect(describeEditWay({ position: 'right', mode: 'sideBySide' }, false)).toBe('面板在畫面右側，打字區在左')
    expect(describeEditWay({ position: 'floating', mode: 'render' }, false)).toBe('面板可以拖到任何位置，只有結果')
    expect(describeEditWay({ position: 'right', mode: 'stacked' }, true)).toBe('打字區在上，結果在下')
  })
})
