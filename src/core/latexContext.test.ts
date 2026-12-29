import { describe, expect, it } from 'vitest'
import { deleteBracketPairIn, latexRegion, typeBracketIn } from './latexContext'

/** 以 `‸` 標示游標，回傳公式範圍的文字 */
function region(source: string): string | null {
  const caret = source.indexOf('‸')
  const text = source.replace('‸', '')
  const range = latexRegion(text, caret)
  return range && text.slice(...range)
}

describe('latexRegion', () => {
  it('在 $...$、$$...$$ 之內', () => {
    expect(region('面積 $\\pi‸ r$ 公分')).toBe('$\\pi r')
    expect(region('$$a\n\\fr‸$$')).toBe('$$a\n\\fr')
    expect(region('$x$ 與 $\\fr‸$')).toBe('$\\fr')
  })

  it('還沒打結尾的 $ 也算', () => {
    expect(region('$\\fr‸')).toBe('$\\fr')
    expect(region('$$\\fr‸')).toBe('$$\\fr')
    expect(region('$‸')).toBe('$')
    expect(region('> $$a\n> \\fr‸')).toBe('$$a\n> \\fr')
  })

  it('在公式之外', () => {
    for (const source of ['\\fr‸', '$x$ \\fr‸', '$x$‸', '$$x$$‸', '$$x$$ \\fr‸', '\\$\\fr‸', '$ \\fr‸', '‸$x$']) {
      expect(region(source)).toBeNull()
    }
  })

  it('程式碼區塊內與圖片之後不算', () => {
    expect(region('```\n$\\fr‸')).toBeNull()
    expect(region('```\n$\\fr‸\n```')).toBeNull()
    expect(region('$a￼\\fr‸')).toBeNull()
    expect(region('￼$\\fr‸')).toBe('$\\fr')
  })
})

describe('公式內的括號', () => {
  it('位置換算回整段文字，只看公式內的括號', () => {
    const text = '{ $a^{b}$'
    expect(typeBracketIn(latexRegion(text, 7)!, text, 7, 7, '}')).toEqual({ from: 8, to: 8, insert: '', caret: 8 })
    expect(typeBracketIn([2, 4], '甲 $x$', 4, 4, '{')).toEqual({ from: 4, to: 4, insert: '{}', caret: 5 })
    expect(deleteBracketPairIn([1, 4], 'a${}$', 3)).toEqual({ from: 2, to: 4, insert: '', caret: 2 })
  })

  it('選取範圍超出公式時不處理', () => {
    expect(typeBracketIn([0, 2], '$x$ y', 1, 5, '{')).toBeNull()
  })
})
