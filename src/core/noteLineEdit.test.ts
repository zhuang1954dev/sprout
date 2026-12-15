import { describe, expect, it } from 'vitest'
import { applyTextEdits } from './autoNumber'
import { noteBackspace, noteCaret, noteLineRanges, noteNewLine } from './noteLineEdit'

describe('noteLineRanges', () => {
  it('找出以 > 開頭的行與記號範圍', () => {
    expect(noteLineRanges('需求\n> 訪談\n>\n>> 上限\n\\> 文字')).toEqual([
      { line: [3, 7], marker: [3, 5] },
      { line: [8, 9], marker: [8, 9] },
      { line: [10, 15], marker: [10, 11] },
    ])
  })
})

describe('noteNewLine', () => {
  const run = (text: string, start: number, end = start) => {
    const result = noteNewLine(text, start, end)
    return result && { text: applyTextEdits(text, result.edits), caret: result.caret }
  }

  it('備註行行尾換行：下一行補上「> 」', () => {
    expect(run('> 訪談', 4)).toEqual({ text: '> 訪談\n> ', caret: 7 })
  })

  it('備註行中間換行：後面的文字移到新的備註行', () => {
    expect(run('> 訪談紀錄', 4)).toEqual({ text: '> 訪談\n> 紀錄', caret: 7 })
  })

  it('取代選取的文字', () => {
    expect(run('> 訪談紀錄', 3, 5)).toEqual({ text: '> 訪\n> 錄', caret: 6 })
  })

  it('只有記號的備註行：同樣補上「> 」，不移除記號', () => {
    expect(run('> 訪談\n> ', 7)).toEqual({ text: '> 訪談\n> \n> ', caret: 10 })
    expect(run('> 訪談\n>', 6)).toEqual({ text: '> 訪談\n>\n> ', caret: 9 })
  })

  it('一般行、游標在記號之前、選取跨行：不適用', () => {
    expect(run('訪談', 2)).toBeNull()
    expect(run('> 訪談', 0)).toBeNull()
    expect(run('> 訪談\n> 預算', 3, 9)).toBeNull()
  })
})

describe('noteBackspace', () => {
  const run = (text: string, start: number, end = start) => {
    const result = noteBackspace(text, start, end)
    return result && { text: applyTextEdits(text, result.edits), caret: result.caret }
  }

  it('游標在記號之後：移除記號', () => {
    expect(run('需求\n> 訪談', 5)).toEqual({ text: '需求\n訪談', caret: 3 })
    expect(run('需求\n>訪談', 4)).toEqual({ text: '需求\n訪談', caret: 3 })
    expect(run('> 訪談', 1)).toEqual({ text: '訪談', caret: 0 })
  })

  it('游標在文字中、在行首、有選取、一般行：不適用', () => {
    expect(run('> 訪談', 3)).toBeNull()
    expect(run('需求\n> 訪談', 3)).toBeNull()
    expect(run('> 訪談', 2, 3)).toBeNull()
    expect(run('需求', 1)).toBeNull()
  })
})

describe('noteCaret', () => {
  it('游標在記號之前或中間：移到記號之後', () => {
    expect(noteCaret('需求\n> 訪談', 3, false)).toBe(5)
    expect(noteCaret('需求\n> 訪談', 4, false)).toBe(5)
    expect(noteCaret('>', 0, false)).toBe(1)
  })

  it('按 ← 從行首往左移入：移到上一行行尾', () => {
    expect(noteCaret('需求\n> 訪談', 4, true)).toBe(2)
  })

  it('第一行按 ← 移入：留在記號之後', () => {
    expect(noteCaret('> 訪談', 1, true)).toBe(2)
  })

  it('游標在記號之後或不是備註行：不移動', () => {
    expect(noteCaret('需求\n> 訪談', 5, false)).toBeNull()
    expect(noteCaret('需求\n> 訪談', 0, false)).toBeNull()
    expect(noteCaret('\\> 文字', 0, false)).toBeNull()
  })
})
