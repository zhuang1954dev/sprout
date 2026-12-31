import { describe, expect, it } from 'vitest'
import { defaultFloatingRect, dockEdgeAt, fitRect, resizeRect } from './floatingPanel'

const view = { width: 1200, height: 800 }
const rect = { x: 100, y: 100, width: 440, height: 480 }

describe('fitRect', () => {
  it('在視窗內時不變', () => {
    expect(fitRect(rect, view)).toEqual(rect)
  })

  it('超出視窗時移回，大小不變', () => {
    expect(fitRect({ ...rect, x: 1000, y: -50 }, view)).toEqual({ ...rect, x: 760, y: 0 })
    expect(fitRect({ ...rect, x: -30, y: 700 }, view)).toEqual({ ...rect, x: 0, y: 320 })
  })

  it('視窗變小時先移回，放不下時再縮小', () => {
    expect(fitRect({ ...rect, x: 500 }, { width: 600, height: 800 })).toEqual({ ...rect, x: 160 })
    expect(fitRect(rect, { width: 400, height: 300 })).toEqual({ x: 0, y: 0, width: 400, height: 300 })
  })
})

describe('resizeRect', () => {
  it('拖曳右下角：左上角不動', () => {
    expect(resizeRect(rect, { x: 'right', y: 'bottom' }, { x: 50, y: 20 }, view)).toEqual({ x: 100, y: 100, width: 490, height: 500 })
  })

  it('拖曳左上角：右下角不動', () => {
    expect(resizeRect(rect, { x: 'left', y: 'top' }, { x: -40, y: 30 }, view)).toEqual({ x: 60, y: 130, width: 480, height: 450 })
  })

  it('拖曳單一邊時，另一個方向不變', () => {
    expect(resizeRect(rect, { x: 'right' }, { x: 10, y: 99 }, view)).toEqual({ ...rect, width: 450 })
    expect(resizeRect(rect, { y: 'top' }, { x: 99, y: -10 }, view)).toEqual({ ...rect, y: 90, height: 490 })
  })

  it('不小於寬 320px、高 240px，對側的邊不動', () => {
    expect(resizeRect(rect, { x: 'left', y: 'top' }, { x: 900, y: 900 }, view)).toEqual({ x: 220, y: 340, width: 320, height: 240 })
    expect(resizeRect(rect, { x: 'right', y: 'bottom' }, { x: -900, y: -900 }, view)).toEqual({ x: 100, y: 100, width: 320, height: 240 })
  })

  it('不超出視窗', () => {
    expect(resizeRect(rect, { x: 'left', y: 'top' }, { x: -900, y: -900 }, view)).toEqual({ x: 0, y: 0, width: 540, height: 580 })
    expect(resizeRect(rect, { x: 'right', y: 'bottom' }, { x: 2000, y: 2000 }, view)).toEqual({ x: 100, y: 100, width: 1100, height: 700 })
  })
})

describe('defaultFloatingRect', () => {
  it('在畫布右上角、上方按鈕的下面，使用預設大小', () => {
    expect(defaultFloatingRect({ x: 0, y: 0, width: 1200, height: 800 }, view)).toEqual({ x: 744, y: 74, width: 440, height: 480 })
  })
})

describe('dockEdgeAt', () => {
  const area = { x: 260, y: 53, width: 940, height: 747 }

  it('靠近右、左、下邊緣時停靠', () => {
    expect(dockEdgeAt({ x: 1190, y: 300 }, area)).toBe('right')
    expect(dockEdgeAt({ x: 270, y: 300 }, area)).toBe('left')
    expect(dockEdgeAt({ x: 700, y: 790 }, area)).toBe('bottom')
  })

  it('超出邊緣（例如左側欄上）仍停靠', () => {
    expect(dockEdgeAt({ x: 100, y: 300 }, area)).toBe('left')
  })

  it('其他位置與上方邊緣不停靠', () => {
    expect(dockEdgeAt({ x: 700, y: 400 }, area)).toBeNull()
    expect(dockEdgeAt({ x: 700, y: 55 }, area)).toBeNull()
  })

  it('角落取較近的邊緣', () => {
    expect(dockEdgeAt({ x: 1195, y: 780 }, area)).toBe('right')
    expect(dockEdgeAt({ x: 1170, y: 798 }, area)).toBe('bottom')
  })
})
