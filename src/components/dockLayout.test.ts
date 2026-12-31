import { describe, expect, it } from 'vitest'
import { clampDockSize, dockLayout } from './dockLayout'

const sizes = { right: null, left: null, bottom: null }

describe('clampDockSize', () => {
  it('範圍內維持拖曳的大小', () => {
    expect(clampDockSize('left', 500, 440, 800)).toBe(500)
  })

  it('不小於最小值（左右 320px、下方 240px）', () => {
    expect(clampDockSize('right', 100, 440, 800)).toBe(320)
    expect(clampDockSize('left', 100, 440, 800)).toBe(320)
    expect(clampDockSize('bottom', 100, 320, 500)).toBe(240)
  })

  it('畫布至少保留寬 400px、高 200px', () => {
    expect(clampDockSize('left', 2000, 440, 800)).toBe(840)
    expect(clampDockSize('bottom', 2000, 320, 500)).toBe(620)
  })

  it('空間不足時以面板最小值為準', () => {
    expect(clampDockSize('right', 500, 320, 200)).toBe(320)
  })
})

describe('dockLayout', () => {
  it('沒有面板時只有畫布', () => {
    expect(dockLayout({ edit: null, side: false, sizes }).gridTemplateAreas).toBe('"canvas"')
  })

  it('固定在右側：預設 440px，和其他面板上下並列', () => {
    const layout = dockLayout({ edit: 'right', side: true, sizes })
    expect(layout.gridTemplateAreas).toBe('"canvas edit" "canvas side"')
    expect(layout.gridTemplateColumns).toContain('clamp(320px, 440px, 100% - 400px)')
  })

  it('只有其他面板時右側同樣預設 440px', () => {
    const layout = dockLayout({ edit: null, side: true, sizes })
    expect(layout.gridTemplateAreas).toBe('"canvas side"')
    expect(layout.gridTemplateColumns).toContain('clamp(320px, 440px, 100% - 400px)')
  })

  it('固定在左側：編輯面板在畫布左邊，其他面板仍在右側', () => {
    expect(dockLayout({ edit: 'left', side: false, sizes }).gridTemplateAreas).toBe('"edit canvas"')
    expect(dockLayout({ edit: 'left', side: true, sizes }).gridTemplateAreas).toBe('"edit canvas side"')
  })

  it('固定在下方：編輯面板維持全寬，其他面板只佔上方', () => {
    const layout = dockLayout({ edit: 'bottom', side: true, sizes: { ...sizes, bottom: 360 } })
    expect(layout.gridTemplateAreas).toBe('"canvas side" "edit edit"')
    expect(layout.gridTemplateRows).toContain('clamp(240px, 360px, 100% - 200px)')
  })

  it('有面板的那一邊與畫面邊緣相距 16px，沒有面板的那一邊畫布到底', () => {
    expect(dockLayout({ edit: 'left', side: false, sizes })).toMatchObject({ paddingLeft: 16, paddingRight: 0 })
    expect(dockLayout({ edit: null, side: true, sizes })).toMatchObject({ paddingLeft: 0, paddingRight: 16 })
    expect(dockLayout({ edit: 'bottom', side: false, sizes })).toMatchObject({ paddingLeft: 0, paddingRight: 0, paddingBottom: 16 })
  })
})
