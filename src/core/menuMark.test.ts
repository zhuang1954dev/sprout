import { describe, expect, it } from 'vitest'
import { markedIndex } from './menuMark'

describe('markedIndex', () => {
  it('還沒有標示時，按「上一項」或「下一項」都標示第一項', () => {
    expect(markedIndex(-1, 3, 1)).toBe(0)
    expect(markedIndex(-1, 3, -1)).toBe(0)
  })

  it('依序移動，到頭尾時接到另一端', () => {
    expect(markedIndex(0, 3, 1)).toBe(1)
    expect(markedIndex(2, 3, 1)).toBe(0)
    expect(markedIndex(0, 3, -1)).toBe(2)
  })

  it('沒有可以標示的項目', () => {
    expect(markedIndex(-1, 0, 1)).toBe(-1)
  })
})
