import { describe, expect, it } from 'vitest'
import { editableOffset, formulaRanges, formulaSource, formulaToText, parseFormulaText, textToFormula } from './plainTextFormula'

const f = (latex: string) => ({ type: 'formula', latex })
const t = (text: string) => ({ type: 'text', text })
const d = (latex: string) => ({ type: 'formula', latex, display: true })

describe('parseFormulaText', () => {
  it('沒有公式時為純文字', () => {
    expect(parseFormulaText('一般文字')).toEqual([t('一般文字')])
    expect(parseFormulaText('')).toEqual([])
  })

  it('四種公式寫法', () => {
    expect(parseFormulaText('面積 $\\pi r^2$ 公分')).toEqual([t('面積 '), f('\\pi r^2'), t(' 公分')])
    expect(parseFormulaText('$$ a+b $$')).toEqual([d(' a+b ')])
    expect(parseFormulaText('\\(x\\)與\\[y\\]')).toEqual([f('x'), t('與'), d('y')])
  })

  it('$ 後接空白、結尾 $ 後接數字不是公式', () => {
    expect(parseFormulaText('價格 $ 5 元')).toEqual([t('價格 $ 5 元')])
    expect(parseFormulaText('$5 到 $6')).toEqual([t('$5 到 $6')])
    expect(parseFormulaText('a $x $')).toEqual([t('a $x $')])
  })

  it('\\$ 為錢號', () => {
    expect(parseFormulaText('\\$5 與 $x$')).toEqual([t('$5 與 '), f('x')])
  })

  it('unescapeDollar：\\$ 先換成 $ 再判斷，程式碼區塊內不換', () => {
    expect(parseFormulaText('\\$S=Y-C\\$', true)).toEqual([f('S=Y-C')])
    expect(parseFormulaText('\\$\\$ \\boxed{S=10,000} \\$\\$', true)).toEqual([d(' \\boxed{S=10,000} ')])
    expect(parseFormulaText('價格 \\$5 到 \\$10', true)).toEqual([t('價格 $5 到 $10')])
    expect(parseFormulaText('```\n\\$a\\$\n```\n\\$b\\$', true)).toEqual([t('```\n\\$a\\$\n```\n'), f('b')])
  })

  it('unescapeDollar：AI 對話複製的內容，未配對的 \\$ 不配成公式，公式內 \\<、\\\\% 還原（#518）', () => {
    const source = String.raw`錢號被跳脫成 \$（例如 \$S=Y-C\$、\$\$ \boxed{APS=20\\%} \$\$、\$Y\<C\$）。`
    expect(parseFormulaText(source, true)).toEqual([
      t('錢號被跳脫成 $（例如 '),
      f('S=Y-C'),
      t('、'),
      d(' \\boxed{APS=20\\%} '),
      t('、'),
      f('Y<C'),
      t('）。'),
    ])
  })

  it('unescapeDollar：公式內 \\ 後接標點拿掉一個 \\，後接字母不變（#520）', () => {
    expect(parseFormulaText(String.raw`\$a\\,b\$`, true)).toEqual([f('a\\,b')])
    expect(parseFormulaText(String.raw`\$\\{x\\}\$`, true)).toEqual([f('\\{x\\}')])
    expect(parseFormulaText(String.raw`\$x\_1\$`, true)).toEqual([f('x_1')])
    expect(parseFormulaText(String.raw`\$\frac{1}{2}\$`, true)).toEqual([f('\\frac{1}{2}')])
  })

  it('unescapeDollar：沒有配對的 \\$ 是錢號（#518）', () => {
    expect(parseFormulaText(String.raw`價格 \$5 和 \$6`, true)).toEqual([t('價格 $5 和 $6')])
    expect(parseFormulaText(String.raw`只有一個 \$`, true)).toEqual([t('只有一個 $')])
    expect(parseFormulaText(String.raw`\$a`+'\n'+String.raw`b\$`, true)).toEqual([t('$a\nb$')])
    expect(parseFormulaText(String.raw`\$\$`+'\n\n'+String.raw`x\$\$`, true)).toEqual([t('$$\n\nx$$')])
  })

  it('unescapeDollar：很長的一行也能在短時間內完成', () => {
    const started = performance.now()
    parseFormulaText(String.raw`\$x `.repeat(20000) + String.raw`\$\$ `.repeat(20000), true)
    expect(performance.now() - started).toBeLessThan(1000)
  })

  it('公式內的 \\$ 不結束公式；單一 $ 不跨行', () => {
    expect(parseFormulaText('$a\\$b$')).toEqual([f('a\\$b')])
    expect(parseFormulaText('$a\nb$')).toEqual([t('$a\nb$')])
  })

  it('沒有結尾或內容空白時保留原文', () => {
    expect(parseFormulaText('$x')).toEqual([t('$x')])
    expect(parseFormulaText('$$ $$')).toEqual([t('$$ $$')])
    expect(parseFormulaText('\\(x')).toEqual([t('\\(x')])
  })
})

describe('區塊公式', () => {
  it('寫在文字中間也是區塊公式，前後文字不變', () => {
    expect(parseFormulaText('面積 $$\\pi r^2$$ 公分')).toEqual([t('面積 '), d('\\pi r^2'), t(' 公分')])
  })

  it('可以跨行，保留記號與公式之間的空白與換行，轉回文字時不變', () => {
    expect(parseFormulaText('$$\nA = 1 \\\\\nC = 2\n$$')).toEqual([d('\nA = 1 \\\\\nC = 2\n')])
    expect(parseFormulaText('\\[\na\n\\]')).toEqual([d('\na\n')])
    const text = [t('$$\nA\n$$')] as never
    expect(formulaToText(textToFormula(text))).toEqual(text)
  })

  it('記號之間有空行時不是公式', () => {
    expect(parseFormulaText('$$\nA\n\nC\n$$')).toEqual([t('$$\nA\n\nC\n$$')])
    expect(parseFormulaText('$$A\n  \n$$')).toEqual([t('$$A\n  \n$$')])
  })

  it('備註行中的多行區塊公式：後續各行的 > 不算在公式裡；不能從一般行跨到備註行', () => {
    expect(parseFormulaText('> $$\n> a\n> $$')).toEqual([t('> '), d('\na\n')])
    expect(formulaToText(parseFormulaText('> $$\n> a\n> $$'))).toEqual([t('> $$\n> a\n> $$')])
    expect(parseFormulaText('$$a\n> b$$')).toEqual([t('$$a\n> b$$')])
    expect(parseFormulaText('> $$a\nb$$')).toEqual([t('> $$a\nb$$')])
  })

  it('轉為文字時寫成 $$...$$，備註行中的換行補上 >，轉回後一致', () => {
    const body = [t('面積\n'), d('A\nC'), t('\n'), f('x')]
    expect(formulaToText(body as never)).toEqual([t('面積\n$$A\nC$$\n$x$')])
    expect(textToFormula(formulaToText(body as never))).toEqual(body)
    const note = [t('文字\n> '), d('A\nC')]
    expect(formulaToText(note as never)).toEqual([t('文字\n> $$A\n> C$$')])
    expect(textToFormula(formulaToText(note as never))).toEqual(note)
  })

  it('editableOffset 依展開後的長度計算', () => {
    const content = [t('> '), d('A\nC'), t('x')] as never
    expect(editableOffset(content, 1, 1)).toBe(2 + '$$A\n> C$$'.length)
    expect(editableOffset(content, 2, 1)).toBe(2 + '$$A\n> C$$'.length + 1)
  })

  it('formulaRanges 涵蓋跨行的區塊公式', () => {
    expect(formulaRanges('a\n$$\nx\n$$')).toEqual([[2, 9]])
  })
})

describe('formulaToText／textToFormula', () => {
  const image = { type: 'image', assetId: 'img1', width: 100, height: 50 } as const

  it('公式轉為 $latex$ 文字，轉回後一致', () => {
    const content = [t('面積 '), f('\\pi r^2'), t(' 公分'), image, f('x')]
    const text = formulaToText(content as never)
    expect(text).toEqual([t('面積 $\\pi r^2$ 公分'), image, t('$x$')])
    expect(textToFormula(text)).toEqual(content)
  })

  it('文字中會被誤判為公式的 $ 改寫為 \\$，轉回後仍是文字', () => {
    const content = [t('價格 $a$ 與 '), f('y')]
    const text = formulaToText(content as never)
    expect(text).toEqual([t('價格 \\$a\\$ 與 $y$')])
    expect(textToFormula(text)).toEqual(content)
  })

  it('editableOffset 換算展開後的位置', () => {
    const content = [t('面積 '), f('\\pi'), t(' 公分'), image] as never
    expect(editableOffset(content, 0, 1)).toBe(1)
    expect(editableOffset(content, 1, 0)).toBe(3)
    expect(editableOffset(content, 1, 1)).toBe(8)
    expect(editableOffset(content, 2, 2)).toBe(10)
    expect(editableOffset(content, 3, 1)).toBe(12)
    expect(editableOffset(content, 9, 0)).toBe(12)
    expect(editableOffset([t('價格 $a$ 與 '), f('y')] as never, 0, 5)).toBe(6)
  })

  it('不會誤判的 $ 保持原樣；escapeAll 時一律改寫', () => {
    const content = [t('$5 到 $6')]
    expect(formulaToText(content as never)).toEqual(content)
    expect(formulaToText([...content, f('x')] as never, true)).toEqual([t('\\$5 到 \\$6$x$')])
    expect(textToFormula([t('\\$5 到 \\$6 值 $x$')] as never)).toEqual([t('$5 到 $6 值 '), f('x')])
  })
})

describe('formulaSource', () => {
  it('公式轉為 $latex$，文字中的 $ 與 \\$ 原樣保留（#504）', () => {
    expect(formulaSource([t('$a$ \\$HOME '), f('x')] as never)).toEqual([t('$a$ \\$HOME $x$')])
  })
})

describe('formulaRanges', () => {
  it('回傳公式原始碼的範圍，含分隔符號', () => {
    expect(formulaRanges('面積 $\\pi r^2$ 與 $$x$$')).toEqual([
      [3, 12],
      [15, 20],
    ])
  })

  it('錢號與不成立的 $ 不算公式', () => {
    expect(formulaRanges('\\$5 和 $ 10')).toEqual([])
    expect(formulaRanges('\\(a\\) b')).toEqual([[0, 5]])
  })
})

describe('程式碼區塊內不轉換公式', () => {
  it('程式碼區塊內的 $...$ 維持文字，區塊外照常轉換', () => {
    expect(textToFormula([t('```\n$a$\n```\n$b$')] as never)).toEqual([t('```\n$a$\n```\n'), f('b')])
  })

  it('公式不跨進程式碼區塊', () => {
    expect(textToFormula([t('$$a\n```\n$$\n```')] as never)).toEqual([t('$$a\n```\n$$\n```')])
  })
})

describe('程式碼區塊內的錢號（#492）', () => {
  const content = [t('文字 $a$\n```\necho $HOME\n```\n$b$')] as never

  it('只改寫程式碼區塊外的 $，反覆轉換內容不變', () => {
    const text = formulaToText(content)
    expect(text).toEqual([t('文字 \\$a\\$\n```\necho $HOME\n```\n\\$b\\$')])
    expect(textToFormula(text)).toEqual(content)
    expect(formulaToText(textToFormula(text))).toEqual(text)
  })

  it('插入內容（escapeAll）：備註中與含圖片的程式碼區塊也不改寫', () => {
    const image = { type: 'image', assetId: 'img1', width: 100, height: 50 }
    expect(formulaToText([t('$5\n> ```\n> $x\n> ```\n$6')] as never, true)).toEqual([t('\\$5\n> ```\n> $x\n> ```\n\\$6')])
    expect(formulaToText([t('```\n$x'), image, t('$y\n```\n$6')] as never, true)).toEqual([t('```\n$x'), image, t('$y\n```\n\\$6')])
  })

  it('editableOffset 只計入程式碼區塊外多出的反斜線', () => {
    const raw = '文字 $a$\n```\necho $HOME\n```\n$b$'
    expect(editableOffset(content, 0, raw.indexOf('$HOME') + 1)).toBe(raw.indexOf('$HOME') + 1 + 2)
    expect(editableOffset(content, 0, raw.length)).toBe(raw.length + 4)
  })
})

describe('備註行中的行內公式', () => {
  it('跨行時去掉後續各行的備註記號，不跨到一般行', () => {
    expect(parseFormulaText('> \\(a\n> b\\)')).toEqual([{ type: 'text', text: '> ' }, { type: 'formula', latex: 'a\nb' }])
    expect(formulaRanges('> \\(a\nb\\)')).toEqual([])
  })
})
