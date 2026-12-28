import { describe, expect, it } from 'vitest'
import { applyTextEdits } from './autoNumber'
import { caretAfterMarker, caretBeforeNote, noteBackspace, noteLineRanges, noteNewLine, noteDelete } from './noteLineEdit'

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

describe('備註記號與游標（#509）', () => {
  it('游標在記號之前或之中時移到記號之後，其他位置不動', () => {
    expect([0, 1, 2, 3, 4, 5].map((pos) => caretAfterMarker('x\n> ab', pos))).toEqual([null, null, 4, 4, null, null])
    expect([0, 1, 2].map((pos) => caretAfterMarker('>ab', pos))).toEqual([1, null, null])
    expect(caretAfterMarker('\\> ab', 0)).toBeNull()
    // 第一行是空行時，游標可以停在空行
    expect(caretAfterMarker('\n> ab', 0)).toBeNull()
  })

  it('行尾按 Delete 時，接上來的備註行不含記號', () => {
    expect(noteDelete('x\n> ab', 1, 1)).toEqual({ edits: [{ at: 1, remove: 3, insert: '' }], caret: 1 })
    expect(noteDelete('> a\n>b', 3, 3)).toEqual({ edits: [{ at: 3, remove: 2, insert: '' }], caret: 3 })
  })

  it('空行、有選取、下一行不是備註行、不在行尾時不處理 Delete', () => {
    expect(noteDelete('\n> ab', 0, 0)).toBeNull()
    expect(noteDelete('x\n> ab', 0, 1)).toBeNull()
    expect(noteDelete('x\nab', 1, 1)).toBeNull()
    expect(noteDelete('xy\n> ab', 1, 1)).toBeNull()
    expect(noteDelete('x', 1, 1)).toBeNull()
  })

  it('在記號之後往左移到上一行行尾；備註是第一行時不動', () => {
    expect(caretBeforeNote('x\n> ab', 4)).toBe(1)
    expect(caretBeforeNote('> a\n> b', 6)).toBe(3)
    expect(caretBeforeNote('> ab', 2)).toBe(2)
    expect(caretBeforeNote('x\n> ab', 5)).toBeNull()
    expect(caretBeforeNote('x\nab', 2)).toBeNull()
  })
})
