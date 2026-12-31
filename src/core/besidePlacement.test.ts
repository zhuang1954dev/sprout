import { describe, expect, it } from 'vitest'
import { placeBeside } from './besidePlacement'

const area = { x: 0, y: 0, width: 1200, height: 700 }
const size = { width: 400, height: 300 }
const anchor = { x: 400, y: 200, width: 80, height: 40 }
const base = { anchor, avoid: [], size, area, gap: 10, prefer: 'right' as const }

describe('placeBeside', () => {
  it('放在優先的那一側，上緣對齊項目', () => {
    expect(placeBeside(base)).toEqual({ x: 490, y: 200 })
    expect(placeBeside({ ...base, anchor: { ...anchor, x: 600 }, prefer: 'left' })).toEqual({ x: 190, y: 200 })
  })

  it('避開子節點：放在子節點的外側', () => {
    expect(placeBeside({ ...base, avoid: [{ x: 520, y: 180, width: 80, height: 100 }] })).toEqual({ x: 610, y: 200 })
  })

  it('優先的那一側放不下時改放另一側', () => {
    expect(placeBeside({ ...base, anchor: { ...anchor, x: 1000 } })).toEqual({ x: 590, y: 200 })
  })

  it('左右都放不下時放在下方', () => {
    const narrow = { ...area, width: 700 }
    expect(placeBeside({ ...base, anchor: { ...anchor, x: 300, y: 100 }, area: narrow })).toEqual({ x: 300, y: 150 })
  })

  it('兩側會蓋住其他節點時改放下方', () => {
    const others = [
      { x: 600, y: 200, width: 80, height: 40 },
      { x: 200, y: 200, width: 80, height: 40 },
    ]
    expect(placeBeside({ ...base, others })).toEqual({ x: 400, y: 250 })
  })

  it('優先放在下方時，放不下才改放上方', () => {
    expect(placeBeside({ ...base, prefer: 'below' })).toEqual({ x: 400, y: 250 })
    expect(placeBeside({ ...base, prefer: 'below', anchor: { ...anchor, y: 500 } })).toEqual({ x: 400, y: 190 })
  })

  it('下緣超出範圍時往上移', () => {
    expect(placeBeside({ ...base, anchor: { ...anchor, y: 600 } })).toEqual({ x: 490, y: 400 })
  })

  it('項目在範圍外時仍放在範圍內', () => {
    const at = placeBeside({ ...base, anchor: { ...anchor, x: 3000, y: -500 } })
    expect(at.x).toBeLessThanOrEqual(800)
    expect(at.y).toBeGreaterThanOrEqual(0)
  })

  it('優先放在上方並置中對齊，上方放不下時放在下方', () => {
    const bar = { ...base, size: { width: 200, height: 40 }, prefer: 'above' as const, align: 'center' as const }
    expect(placeBeside(bar)).toEqual({ x: 340, y: 150 })
    expect(placeBeside({ ...bar, anchor: { ...anchor, y: 10 } })).toEqual({ x: 340, y: 60 })
  })

  it('放在旁邊並置中對齊時，中間和項目的中間同高', () => {
    expect(placeBeside({ ...base, size: { width: 200, height: 20 }, align: 'center' })).toEqual({ x: 490, y: 210 })
  })
})
