import { describe, expect, it } from 'vitest'
import { editPlaceOf } from './editPlace'

const TEXT = '訪談\n\n> 週五前\n結尾'

describe('editPlaceOf', () => {
  it('游標在一般文字時為打字', () => {
    expect(editPlaceOf(TEXT, 2, 2)).toBe('typing')
    expect(editPlaceOf(TEXT, TEXT.length, TEXT.length)).toBe('typing')
  })

  it('有選取文字時為選取，在備註裡也一樣', () => {
    expect(editPlaceOf(TEXT, 0, 2)).toBe('selection')
    expect(editPlaceOf(TEXT, 6, 8)).toBe('selection')
  })

  it('游標或選取範圍在公式裡時為公式，在備註裡也一樣', () => {
    expect(editPlaceOf('平均 $$', 4, 4)).toBe('formula')
    expect(editPlaceOf('$ab$', 1, 3)).toBe('formula')
    expect(editPlaceOf('> $ab$', 4, 4)).toBe('formula')
    expect(editPlaceOf('$ab$', 0, 4)).toBe('selection')
    expect(editPlaceOf('$ab$', 4, 4)).toBe('typing')
  })

  it('游標在備註行的行首到行尾之間時為備註', () => {
    expect(editPlaceOf(TEXT, 6, 6)).toBe('note')
    expect(editPlaceOf(TEXT, 9, 9)).toBe('note')
    expect(editPlaceOf(TEXT, 10, 10)).toBe('typing')
  })
})
