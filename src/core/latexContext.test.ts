import { describe, expect, it } from 'vitest'
import {
  deleteBracketPairIn,
  deleteEmptyFormula,
  formulaAt,
  insertFormulaAt,
  latexRegion,
  setFormulaDisplay,
  typeBracketIn,
  typeDollar,
  withEditingFormula,
} from './latexContext'
import type { TextEdit } from './latexInput'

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

/** 以 `‸` 標示游標（兩個時為選取範圍） */
function marked(source: string): { text: string; from: number; to: number } {
  const from = source.indexOf('‸')
  const to = source.lastIndexOf('‸')
  return { text: source.replaceAll('‸', ''), from, to: to === from ? from : to - 1 }
}

const applied = (text: string, edit: TextEdit | null) => {
  if (!edit) return null
  const next = text.slice(0, edit.from) + edit.insert + text.slice(edit.to)
  return `${next.slice(0, edit.caret)}‸${next.slice(edit.caret)}`
}

describe('formulaAt', () => {
  const at = (source: string) => {
    const { text, from, to } = marked(source)
    const formula = formulaAt(text, from, to)
    return formula && [text.slice(formula.start, formula.end), formula.latex, formula.display]
  }

  it('游標或選取範圍在成立的公式裡', () => {
    expect(at('面積 $\\pi‸ r$ 公分')).toEqual(['$\\pi r$', '\\pi r', false])
    expect(at('$$a\n‸b$$')).toEqual(['$$a\nb$$', 'a\nb', true])
    expect(at('$‸ab‸$')).toEqual(['$ab$', 'ab', false])
    expect(at('> $$a\n> ‸b$$')).toEqual(['$$a\n> b$$', 'a\nb', true])
  })

  it('還不成立的公式：空的、打到一半', () => {
    expect(at('$‸$')).toEqual(['$$', '', false])
    expect(at('$$‸$$')).toEqual(['$$$$', '', true])
    expect(at('$\\alpha ‸$')).toEqual(['$\\alpha $', '\\alpha ', false])
    expect(at('$a$ 與 $‸$ 和 $b$')).toEqual(['$$', '', false])
    // 游標在正要輸入的空行
    expect(at('$$a\n‸\n$$')).toEqual(['$$a\n\n$$', 'a\n\n', true])
  })

  it('不在公式裡', () => {
    for (const source of ['$x$‸', '‸$x$', '$x‸', '$5‸ 到 $6', '$‸\n$', '```\n$‸$\n```', '‸$a$‸', 'a‸']) expect(at(source)).toBeNull()
  })
})

describe('insertFormulaAt', () => {
  const insert = (source: string) => {
    const { text, from, to } = marked(source)
    return applied(text, insertFormulaAt(text, from, to))
  }

  it('在游標處插入空的公式', () => {
    expect(insert('平均 ‸ 分鐘')).toBe('平均 $‸$ 分鐘')
  })

  it('選取一行內的文字時作為公式的內容；其他選取內容保留，插入在後面', () => {
    expect(insert('平均‸ x+1 ‸分')).toBe('平均 $x+1‸$ 分')
    expect(insert('‸a\nb‸')).toBe('a\nb$‸$')
  })

  it('緊接著數字、錢號、反斜線時以空白隔開', () => {
    expect(insert('‸5 元')).toBe('$‸$ 5 元')
    expect(insert('$a$‸$b$')).toBe('$a$ $‸$ $b$')
  })

  it('前面有金額的錢號時，錢號加上跳脫，不和新的公式配成一組', () => {
    expect(insert('價格 $5，‸')).toBe('價格 \\$5，$‸$')
    expect(insert('折扣 $5 ‸')).toBe('折扣 \\$5 $‸$')
    expect(insert('$5 和 $6，‸x+1‸')).toBe('\\$5 和 \\$6，$x+1‸$')
    expect(insert('$a$ 價格 $5，‸')).toBe('$a$ 價格 \\$5，$‸$')
  })

  it('不影響新公式的錢號維持原樣', () => {
    expect(insert('價格 $5\n‸')).toBe('價格 $5\n$‸$')
    expect(insert('價格 \\$5，‸')).toBe('價格 \\$5，$‸$')
  })

  it('已經在公式裡時不插入', () => {
    expect(insert('$a‸$')).toBeNull()
  })
})

describe('setFormulaDisplay', () => {
  const change = (source: string, display: boolean) => {
    const { text, from } = marked(source)
    return applied(text, setFormulaDisplay(text, formulaAt(text, from)!, display, from))
  }

  it('行內與區塊互換，游標留在原本的地方', () => {
    expect(change('甲 $a‸b$ 乙', true)).toBe('甲 $$a‸b$$ 乙')
    expect(change('甲 $$a‸b$$ 乙', false)).toBe('甲 $a‸b$ 乙')
    expect(change('$‸$', true)).toBe('$$‸$$')
  })

  it('換成行內時換行改為空白，備註記號拿掉', () => {
    expect(change('$$\na\nb‸\n$$', false)).toBe('$a b‸$')
    expect(change('> $$a\n> ‸b$$5', false)).toBe('> $a ‸b$ 5')
  })
})

describe('公式的 $', () => {
  it('在公式最後打 $ 時跳過結尾', () => {
    const type = (source: string) => {
      const { text, from, to } = marked(source)
      return applied(text, typeDollar(text, from, to))
    }
    expect(type('$x‸$')).toBe('$x$‸')
    expect(type('$$x$‸$')).toBe('$$x$$‸')
    expect(type('$x‸y$')).toBeNull()
    expect(type('甲‸$x$')).toBeNull()
  })

  it('空的公式按 Backspace 整個刪除', () => {
    const remove = (source: string) => {
      const { text, from } = marked(source)
      return applied(text, deleteEmptyFormula(text, from))
    }
    expect(remove('甲$‸$')).toBe('甲‸')
    expect(remove('甲$$‸$$')).toBe('甲‸')
    expect(remove('$a‸$')).toBeNull()
  })
})

describe('withEditingFormula', () => {
  it('還是文字的公式換成公式；已經是公式時不變', () => {
    const show = (source: string) => {
      const { text, from } = marked(source)
      const formula = formulaAt(text, from)!
      return withEditingFormula([{ type: 'text', text }], formula, text.slice(formula.start, formula.end))
    }
    expect(show('平均 $‸$ 分')).toEqual([{ type: 'text', text: '平均 ' }, { type: 'formula', latex: '' }, { type: 'text', text: ' 分' }])
    const done = [{ type: 'formula' as const, latex: 'x' }]
    expect(withEditingFormula(done, formulaAt('$x$', 1)!, '$x$')).toBe(done)
  })
})
