import katex from 'katex'
import { describe, expect, it } from 'vitest'
import { filterLatexCommands, latexCompletion, LATEX_CATEGORIES, LATEX_CATEGORY_LABELS, LATEX_COMMANDS } from './latexCommands'

const find = (name: string) => LATEX_COMMANDS.find((command) => command.name === name)!
const names = (prefix: string) => filterLatexCommands(prefix).map((command) => command.name)

describe('LaTeX 指令清單', () => {
  it('類別依序為按鈕面板的頁籤，每一類都有指令', () => {
    expect(LATEX_CATEGORIES.map((c) => LATEX_CATEGORY_LABELS[c])).toEqual(['結構', '希臘字母', '運算', '關係', '箭頭', '字型'])
    for (const category of LATEX_CATEGORIES) expect(LATEX_COMMANDS.some((c) => c.category === category)).toBe(true)
  })

  it('涵蓋希臘字母、運算、關係、箭頭、分數和根號、上下標、積分和總和、括號、矩陣環境、字型', () => {
    const all = LATEX_COMMANDS.map((c) => c.name)
    expect(all).toEqual(
      expect.arrayContaining([
        '\\alpha', '\\Omega', '\\times', '\\leq', '\\to', '\\frac', '\\sqrt', '^', '_', '\\int', '\\sum', '\\left(', '\\begin{pmatrix}', '\\mathbb', '\\mathrm',
      ]),
    )
  })

  it('名稱不重複，都有說明', () => {
    expect(new Set(LATEX_COMMANDS.map((c) => c.name)).size).toBe(LATEX_COMMANDS.length)
    expect(LATEX_COMMANDS.every((c) => c.description !== '')).toBe(true)
  })

  it.each(LATEX_COMMANDS.map((c) => [c.name, c] as const))('%s 的範本與預覽都能以 KaTeX 渲染', (_, command) => {
    for (const latex of [command.template.text, command.preview]) {
      expect(() => katex.renderToString(latex, { throwOnError: true, strict: 'error' })).not.toThrow()
    }
  })
})

describe('插入範本', () => {
  it('\\frac 有兩格', () => {
    expect(find('\\frac').template).toEqual({ text: '\\frac{}{}', slots: [6, 8] })
  })

  it('\\alpha 沒有格', () => {
    expect(find('\\alpha').template).toEqual({ text: '\\alpha', slots: [] })
  })

  it('括號與矩陣的格在兩邊之間', () => {
    expect(find('\\left(').template).toEqual({ text: '\\left(  \\right)', slots: [7] })
    expect(find('\\begin{pmatrix}').template).toEqual({ text: '\\begin{pmatrix}  \\end{pmatrix}', slots: [16] })
  })
})

describe('filterLatexCommands', () => {
  it('列出開頭符合的指令', () => {
    expect(names('\\fr')).toEqual(['\\frac', '\\frown'])
  })

  it('完全相同的排最前面', () => {
    expect(names('\\in')[0]).toBe('\\in')
    expect(names('\\in')).toContain('\\int')
  })

  it('區分大小寫', () => {
    expect(names('\\Del')).toEqual(['\\Delta'])
    expect(names('\\del')).toEqual(['\\delta'])
  })

  it('沒有符合、只有 \\ 或沒有 \\ 時為空', () => {
    expect(names('\\zzz')).toEqual([])
    expect(names('\\')).toEqual([])
    expect(names('fr')).toEqual([])
    expect(names('^')).toEqual([])
  })
})

describe('latexCompletion', () => {
  it('出現時標示第一個指令', () => {
    const list = latexCompletion('\\fr')!
    expect(list.commands[list.selected].name).toBe('\\frac')
  })

  it('沒有符合的指令時不出現', () => {
    expect(latexCompletion('\\zzz')).toBeNull()
  })
})
