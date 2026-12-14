import { describe, expect, it } from 'vitest'
import { clampSheetHeight } from './sheetHeightRange'

describe('clampSheetHeight', () => {
  it('範圍內維持原高度', () => {
    expect(clampSheetHeight(300, 600)).toBe(300)
  })

  it('不超過可見高度的 85%', () => {
    expect(clampSheetHeight(580, 600)).toBe(510)
  })

  it('不低於可見高度的 25%', () => {
    expect(clampSheetHeight(100, 800)).toBe(200)
  })

  it('25% 不到 120px 時最小為 120px（例：橫向 300px 高）', () => {
    expect(clampSheetHeight(60, 300)).toBe(120)
  })

  it('可見高度太矮時以最小值為準', () => {
    expect(clampSheetHeight(200, 130)).toBe(120)
  })
})
