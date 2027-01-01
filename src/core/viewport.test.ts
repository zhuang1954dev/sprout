import { describe, expect, it } from 'vitest'
import type { Point, Viewport } from './viewport'
import { MAX_SCALE, MIN_SCALE, centerAt, centerOn, easeViewport, ensureVisible, focusViewport, pinch, viewCenter, viewportAt, zoomAt } from './viewport'

const toScreen = (v: Viewport, world: Point): Point => ({
  x: v.x + world.x * v.scale,
  y: v.y + world.y * v.scale,
})

const toWorld = (v: Viewport, screen: Point): Point => ({
  x: (screen.x - v.x) / v.scale,
  y: (screen.y - v.y) / v.scale,
})

describe('zoomAt', () => {
  it('縮放後指定點下方的內容位置不變', () => {
    const v: Viewport = { x: 100, y: 50, scale: 1 }
    const point = { x: 300, y: 200 }
    const world = toWorld(v, point)
    const next = zoomAt(v, 2, point)
    expect(next.scale).toBe(2)
    expect(toScreen(next, world)).toEqual(point)
  })

  it('縮放比例限制在範圍內', () => {
    const v: Viewport = { x: 0, y: 0, scale: 1 }
    expect(zoomAt(v, 100, { x: 0, y: 0 }).scale).toBe(MAX_SCALE)
    expect(zoomAt(v, 0.001, { x: 0, y: 0 }).scale).toBe(MIN_SCALE)
  })
})

describe('pinch', () => {
  const start: Viewport = { x: 50, y: 50, scale: 1 }
  const from: [Point, Point] = [
    { x: 100, y: 100 },
    { x: 200, y: 100 },
  ]

  it('兩指張開一倍時放大一倍，中點內容不動', () => {
    const to: [Point, Point] = [
      { x: 50, y: 100 },
      { x: 250, y: 100 },
    ]
    const next = pinch(start, from, to)
    expect(next.scale).toBe(2)
    const world = toWorld(start, { x: 150, y: 100 })
    expect(toScreen(next, world)).toEqual({ x: 150, y: 100 })
  })

  it('兩指同向移動時只平移', () => {
    const to: [Point, Point] = [
      { x: 130, y: 120 },
      { x: 230, y: 120 },
    ]
    expect(pinch(start, from, to)).toEqual({ x: 80, y: 70, scale: 1 })
  })

  it('捏合時中點內容跟著新的中點移動', () => {
    const to: [Point, Point] = [
      { x: 140, y: 150 },
      { x: 190, y: 150 },
    ]
    const next = pinch(start, from, to)
    expect(next.scale).toBe(0.5)
    const world = toWorld(start, { x: 150, y: 100 })
    expect(toScreen(next, world)).toEqual({ x: 165, y: 150 })
  })

  it('縮放比例限制在範圍內', () => {
    const to: [Point, Point] = [
      { x: 0, y: 100 },
      { x: 10000, y: 100 },
    ]
    expect(pinch(start, from, to).scale).toBe(MAX_SCALE)
  })

  it('起始兩點重疊時不縮放', () => {
    const same: [Point, Point] = [
      { x: 100, y: 100 },
      { x: 100, y: 100 },
    ]
    expect(pinch(start, same, same).scale).toBe(1)
  })
})

describe('ensureVisible', () => {
  const size = { width: 400, height: 300 }
  const margin = 20

  it('節點已完整可見時不移動', () => {
    const v: Viewport = { x: 200, y: 150, scale: 1 }
    expect(ensureVisible(v, { x: -50, y: -10, width: 100, height: 20 }, size, margin)).toBe(v)
  })

  it('節點超出下方時往上平移到下緣留白處', () => {
    const v: Viewport = { x: 200, y: 150, scale: 1 }
    const next = ensureVisible(v, { x: 0, y: 200, width: 100, height: 20 }, size, margin)
    expect(next).toEqual({ x: 200, y: 60, scale: 1 })
  })

  it('節點超出左上方時往右下平移', () => {
    const v: Viewport = { x: 200, y: 150, scale: 1 }
    const next = ensureVisible(v, { x: -300, y: -200, width: 100, height: 20 }, size, margin)
    expect(next).toEqual({ x: 320, y: 220, scale: 1 })
  })

  it('考慮縮放比例', () => {
    const v: Viewport = { x: 0, y: 0, scale: 2 }
    const next = ensureVisible(v, { x: 150, y: 0, width: 50, height: 20 }, size, margin)
    expect(next.x).toBe(400 - 20 - 400)
  })

  it('節點比可見範圍大時對齊左上留白', () => {
    const v: Viewport = { x: 0, y: 0, scale: 1 }
    const next = ensureVisible(v, { x: 100, y: 100, width: 1000, height: 1000 }, size, margin)
    expect(next).toEqual({ x: -80, y: -80, scale: 1 })
  })
})

describe('viewCenter', () => {
  it('回傳畫面中心對應的心智圖座標與縮放比例', () => {
    const v: Viewport = { x: 100, y: 50, scale: 2 }
    const size = { width: 800, height: 600 }
    const view = viewCenter(v, size)
    expect(view).toEqual({ center: { x: 150, y: 125 }, scale: 2 })
    expect(toScreen(v, view.center)).toEqual({ x: 400, y: 300 })
  })

  it('原點置中時中心為 (0, 0)', () => {
    expect(viewCenter({ x: 400, y: 300, scale: 1 }, { width: 800, height: 600 })).toEqual({
      center: { x: 0, y: 0 },
      scale: 1,
    })
  })
})

describe('viewportAt', () => {
  it('把記錄的中心點放回不同大小畫面的中央', () => {
    const view = viewCenter({ x: 100, y: 50, scale: 2 }, { width: 800, height: 600 })
    const size = { width: 400, height: 900 }
    const v = viewportAt(view, size)
    expect(v.scale).toBe(2)
    expect(toScreen(v, view.center)).toEqual({ x: 200, y: 450 })
  })
})

describe('centerOn', () => {
  it('節點中心位於畫面中央且套用指定比例', () => {
    const size = { width: 400, height: 300 }
    const box = { x: 100, y: -40, width: 80, height: 20 }
    const next = centerOn(box, size, 1)
    expect(next.scale).toBe(1)
    expect(toScreen(next, { x: 140, y: -30 })).toEqual({ x: 200, y: 150 })
  })

  it('比例限制在範圍內', () => {
    const box = { x: 0, y: 0, width: 10, height: 10 }
    expect(centerOn(box, { width: 100, height: 100 }, 10).scale).toBe(MAX_SCALE)
  })
})

describe('centerAt', () => {
  it('保持縮放比例，範圍中心落在畫面中央', () => {
    const v: Viewport = { x: 30, y: -20, scale: 2 }
    const next = centerAt(v, { x: 100, y: 40, width: 60, height: 20 }, { width: 800, height: 400 })
    expect(next.scale).toBe(2)
    expect(toScreen(next, { x: 130, y: 50 })).toEqual({ x: 400, y: 200 })
  })
})

describe('easeViewport', () => {
  const from: Viewport = { x: 0, y: 0, scale: 1 }
  const to: Viewport = { x: 100, y: -50, scale: 1 }

  it('進度 0 為起點、1 為終點，超出範圍取端點', () => {
    expect(easeViewport(from, to, 0)).toEqual(from)
    expect(easeViewport(from, to, 1)).toEqual(to)
    expect(easeViewport(from, to, -0.5)).toEqual(from)
    expect(easeViewport(from, to, 1.5)).toEqual(to)
  })

  it('先快後慢：進度一半時已超過一半距離', () => {
    expect(easeViewport(from, to, 0.5).x).toBeGreaterThan(50)
  })
})

describe('focusViewport', () => {
  const size = { width: 400, height: 300 }
  const margin = 20
  const v: Viewport = { x: 200, y: 150, scale: 1 }
  const inside = { x: 50, y: 20, width: 100, height: 20 }
  const outside = { x: 0, y: 200, width: 100, height: 20 }

  it('center：節點中心落在畫面中央', () => {
    const next = focusViewport(v, inside, size, { move: 'center', margin })
    expect(toScreen(next, { x: 100, y: 30 })).toEqual({ x: 200, y: 150 })
  })

  it('visible：完全在畫面內時不動', () => {
    expect(focusViewport(v, inside, size, { move: 'visible', margin })).toBe(v)
  })

  it('visible：超出畫面時只移到剛好看得到，不置中', () => {
    expect(focusViewport(v, outside, size, { move: 'visible', margin })).toEqual({ x: 200, y: 60, scale: 1 })
  })

  it('visible：下方有按鈕時，移到按鈕上方留出邊距', () => {
    expect(focusViewport(v, outside, size, { move: 'visible', margin, bottom: 50 })).toEqual({ x: 200, y: 10, scale: 1 })
  })

  it('visible：上下都有按鈕而放不下時，以節點上緣為準', () => {
    const tall = { x: 0, y: 200, width: 100, height: 250 }
    const next = focusViewport(v, tall, size, { move: 'visible', margin, top: 40, bottom: 50 })
    expect(toScreen(next, { x: 0, y: 200 }).y).toBe(60)
  })

  it('center：不受下方按鈕影響', () => {
    expect(focusViewport(v, inside, size, { move: 'center', margin, bottom: 50 })).toEqual(focusViewport(v, inside, size, { move: 'center', margin }))
  })

  it('none：超出畫面也不平移', () => {
    expect(focusViewport(v, outside, size, { move: 'none', margin })).toBe(v)
  })

  it('指定縮放：節點中心在畫面上的位置不變', () => {
    const next = focusViewport(v, inside, size, { move: 'none', margin, scale: 2 })
    expect(next.scale).toBe(2)
    expect(toScreen(next, { x: 100, y: 30 })).toEqual(toScreen(v, { x: 100, y: 30 }))
  })

  it('指定縮放後再依 move 移動', () => {
    const centered = focusViewport(v, outside, size, { move: 'center', margin, scale: 0.5 })
    expect(centered.scale).toBe(0.5)
    expect(toScreen(centered, { x: 50, y: 210 })).toEqual({ x: 200, y: 150 })
    const shown = focusViewport(v, outside, size, { move: 'visible', margin, scale: 2 })
    const bottom = toScreen(shown, { x: 0, y: 220 }).y
    expect(bottom).toBeLessThanOrEqual(size.height - margin)
  })

  it('縮放比例限制在範圍內', () => {
    expect(focusViewport(v, inside, size, { move: 'none', margin, scale: 10 }).scale).toBe(MAX_SCALE)
  })
})

describe('上方被按鈕蓋住的高度', () => {
  const view = { width: 400, height: 600 }
  const v: Viewport = { x: 0, y: 0, scale: 1 }

  it('節點在按鈕下面時，移到按鈕下方留出邊距', () => {
    const box = { x: 100, y: 50, width: 80, height: 40 }
    expect(ensureVisible(v, box, view, 16)).toBe(v)
    expect(ensureVisible(v, box, view, 16, 74)).toEqual({ x: 0, y: 40, scale: 1 })
  })

  it('下緣不受影響', () => {
    const box = { x: 100, y: 580, width: 80, height: 40 }
    expect(ensureVisible(v, box, view, 16, 74)).toEqual(ensureVisible(v, box, view, 16))
  })

  it('置中時以按鈕以下的範圍為準', () => {
    const box = { x: 0, y: 0, width: 100, height: 40 }
    expect(centerAt(v, box, view, 100)).toEqual({ x: 150, y: 330, scale: 1 })
    expect(focusViewport(v, box, view, { move: 'center', margin: 16, top: 100 })).toEqual({ x: 150, y: 330, scale: 1 })
  })
})
