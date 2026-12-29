import { describe, expect, it } from 'vitest'
import { LATEX_COMMANDS } from './latexCommands'
import type { TemplateFrame, TextEdit } from './latexInput'
import { editBetween, framesAt, insertCommand, latexQueryAt, nextSlot, shiftFrames } from './latexInput'

const command = (name: string) => LATEX_COMMANDS.find((c) => c.name === name)!

/** 以 `|` 標示游標的文字 */
class Editor {
  frames: TemplateFrame[] = []
  text: string
  caret: number
  constructor(source: string) {
    this.caret = source.indexOf('|')
    this.text = source.replace('|', '')
  }
  apply(edit: TextEdit) {
    this.text = this.text.slice(0, edit.from) + edit.insert + this.text.slice(edit.to)
    this.caret = edit.caret
    this.frames = framesAt(shiftFrames(this.frames, edit), this.caret)
    return this
  }
  type(value: string) {
    return this.apply({ from: this.caret, to: this.caret, insert: value, caret: this.caret + value.length })
  }
  choose(name: string) {
    const from = latexQueryAt(this.text, this.caret)?.start ?? this.caret
    const { edit, frame } = insertCommand(this.text, from, this.caret, command(name))
    this.apply(edit)
    if (frame) this.frames.push(frame)
    return this
  }
  tab() {
    const next = nextSlot(this.frames, this.caret)
    if (next === null) return false
    this.caret = next
    this.frames = framesAt(this.frames, next)
    return true
  }
  toString() {
    return `${this.text.slice(0, this.caret)}|${this.text.slice(this.caret)}`
  }
}

describe('latexQueryAt', () => {
  it('游標前是 \\ 加字母時回傳開頭位置與文字', () => {
    expect(latexQueryAt('a+\\fr', 5)).toEqual({ start: 2, prefix: '\\fr' })
    expect(latexQueryAt('\\frac', 3)).toEqual({ start: 0, prefix: '\\fr' })
  })

  it('只有 \\、\\ 後接符號、後面已有空白或符號時沒有', () => {
    for (const text of ['\\', '\\>', '\\|', '\\fr ', '\\frac{', 'fr']) expect(latexQueryAt(text, text.length)).toBeNull()
  })

  it('換行 \\\\ 後的字母不是指令', () => {
    expect(latexQueryAt('a \\\\b', 5)).toBeNull()
    expect(latexQueryAt('a \\\\\\be', 7)).toEqual({ start: 4, prefix: '\\be' })
  })
})

describe('插入範本與跳格', () => {
  it('\\frac：第一格、第二格、範本後面，之後沒有下一格', () => {
    const editor = new Editor('\\fr|').choose('\\frac')
    expect(String(editor)).toBe('\\frac{|}{}')
    editor.type('a').tab()
    expect(String(editor)).toBe('\\frac{a}{|}')
    editor.type('b').tab()
    expect(String(editor)).toBe('\\frac{a}{b}|')
    expect(editor.tab()).toBe(false)
  })

  it('不用參數的指令直接插入，沒有下一格', () => {
    const editor = new Editor('\\al|+1').choose('\\alpha')
    expect(String(editor)).toBe('\\alpha|+1')
    expect(editor.tab()).toBe(false)
  })

  it('不用參數的指令後面緊接字母時以空白隔開', () => {
    expect(String(new Editor('|x').choose('\\alpha'))).toBe('\\alpha| x')
  })

  it('範本中再插入範本：先跳完裡面的，再回到外面的下一格', () => {
    const editor = new Editor('|').choose('\\frac').choose('\\sqrt').type('x')
    editor.tab()
    expect(String(editor)).toBe('\\frac{\\sqrt{x}|}{}')
    editor.tab()
    expect(String(editor)).toBe('\\frac{\\sqrt{x}}{|}')
  })

  it('游標離開範本後不再跳格', () => {
    const editor = new Editor('|').choose('\\frac')
    editor.frames = framesAt(editor.frames, 0)
    editor.caret = 0
    expect(editor.tab()).toBe(false)
  })

  it('刪掉格的邊界後不再視為範本', () => {
    const editor = new Editor('|').choose('\\frac').type('a')
    editor.apply({ from: 6, to: 10, insert: '', caret: 6 })
    expect(editor.tab()).toBe(false)
  })

  it('在範本之前修改時位置跟著移動', () => {
    const frames = shiftFrames([{ start: 2, end: 11, slots: [8, 10] }], { from: 0, to: 1, insert: 'abc', caret: 3 })
    expect(frames).toEqual([{ start: 4, end: 13, slots: [10, 12] }])
  })
})

describe('editBetween', () => {
  it('以游標判斷重複字元的修改位置', () => {
    expect(editBetween('{}', '{}}', 2)).toEqual({ from: 1, to: 1, insert: '}', caret: 2 })
    expect(editBetween('aab', 'ab', 1)).toEqual({ from: 1, to: 2, insert: '', caret: 1 })
    expect(editBetween('abc', 'axc', 2)).toEqual({ from: 1, to: 2, insert: 'x', caret: 2 })
  })
})
