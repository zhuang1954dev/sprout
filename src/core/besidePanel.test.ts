import { describe, expect, it } from 'vitest'
import { besideAreaOf, besidePanelRect, showBesidePanel } from './besidePanel'

const area = besideAreaOf({ width: 1200, height: 720 }, 74)
const size = { width: 520, height: 330 }
const view = { x: 0, y: 0, scale: 1 }

describe('besidePanelRect', () => {
  it('在節點右邊時上緣對齊，在下方時左緣對齊', () => {
    const node = { x: 200, y: 170, width: 230, height: 120 }
    expect(besidePanelRect(node, 'nodeRight', size, area)).toEqual({ x: 446, y: 170, ...size })
    expect(besidePanelRect(node, 'nodeBelow', size, area)).toEqual({ x: 200, y: 306, ...size })
  })

  it('節點被移到畫面外時，面板仍留在範圍內', () => {
    expect(besidePanelRect({ x: 1500, y: -300, width: 50, height: 30 }, 'nodeRight', size, area)).toEqual({ x: 668, y: 74, ...size })
  })

  it('範圍放不下時縮小', () => {
    const small = besideAreaOf({ width: 400, height: 300 }, 74)
    expect(besidePanelRect({ x: 0, y: 0, width: 50, height: 30 }, 'nodeRight', size, small)).toEqual(small)
  })
})

describe('showBesidePanel', () => {
  it('放得下時不移動', () => {
    expect(showBesidePanel(view, { x: 200, y: 170, width: 230, height: 120 }, 'nodeRight', size, area)).toBe(view)
  })

  it('靠近右緣時往左移，剛好看得到面板', () => {
    const box = { x: 870, y: 170, width: 230, height: 120 }
    const next = showBesidePanel(view, box, 'nodeRight', size, area)
    expect(next).toEqual({ x: 1188 - (870 + 230 + 16 + 520), y: 0, scale: 1 })
  })

  it('靠近下緣時往上移；節點上方留得下動作列時一起留出來', () => {
    const box = { x: 300, y: 430, width: 230, height: 100 }
    const next = showBesidePanel(view, box, 'nodeBelow', size, area, 60)
    expect(430 + next.y + 100 + 16 + 330).toBe(area.y + area.height)
    const high = showBesidePanel(view, { ...box, y: 0 }, 'nodeBelow', size, area, 60)
    expect(high.y).toBe(area.y + 60)
  })

  it('節點和面板放不下時，以節點的左上角為準', () => {
    const next = showBesidePanel(view, { x: 100, y: 200, width: 1100, height: 40 }, 'nodeRight', size, area)
    expect(100 + next.x).toBe(area.x)
  })

  it('面板不跟著縮放：縮小時只有節點變小', () => {
    const half = { x: 0, y: 0, scale: 0.5 }
    const next = showBesidePanel(half, { x: 1600, y: 400, width: 200, height: 40 }, 'nodeRight', size, area)
    expect(next).toEqual({ x: 1188 - (800 + 100 + 16 + 520), y: 0, scale: 0.5 })
  })
})
