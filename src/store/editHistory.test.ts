import { describe, expect, it } from 'vitest'
import type { EditKind, EditState } from '../core/editStep'
import { plainText, textContent } from '../core/content'
import { updateContentWithNote } from '../core/noteLines'
import { createFile, replaceCanvas, setLayout } from '../core/operations'
import { canRedoEditing, canUndoEditing, commit, commitEdit, createHistory, redo, undo } from './history'

/** 模擬編輯區：依序輸入，每次輸入交給 commitEdit */
function editor(initial = '', session = '第一次') {
  let history = createHistory(createFile(initial))
  const [canvas] = history.present.canvases
  const at = { canvasId: canvas.id, nodeId: canvas.rootId }
  let current: EditState = { content: textContent(initial), selection: [initial.length, initial.length] }
  const value = () => plainText(current.content)

  const change = (kind: EditKind, text: string, caret: number, id = session) => {
    const after: EditState = { content: textContent(text), selection: [caret, caret] }
    const next = replaceCanvas(history.present, updateContentWithNote(history.present.canvases[0], canvas.rootId, after.content))
    history = commitEdit(history, next, at, { target: { kind: 'node', id: canvas.rootId }, kind, before: current, after }, id)
    current = after
  }
  const insert = (text: string, kind: EditKind = 'insert', id = session) => {
    const [start, end] = current.selection
    change(kind, value().slice(0, start) + text + value().slice(end), start + text.length, id)
  }
  return {
    /** 一個字一個字輸入 */
    type: (text: string, id = session) => [...text].forEach((char) => insert(char, 'insert', id)),
    newline: () => insert('\n', 'newline'),
    paste: (text: string) => insert(text, 'other'),
    backspace(times = 1) {
      for (let i = 0; i < times; i++) {
        const [caret] = current.selection
        change('delete', value().slice(0, caret - 1) + value().slice(caret), caret - 1)
      }
    },
    replace: (text: string, caret: number) => change('other', text, caret),
    select(start: number, end = start) {
      current = { ...current, selection: [start, end] }
    },
    undo() {
      const step = history.past.at(-1)!
      history = undo(history)
      if (step.edit) current = step.edit.before
    },
    redo() {
      const [step] = history.future
      history = redo(history)
      if (step.edit) current = step.edit.after
    },
    setLayout() {
      history = commit(history, replaceCanvas(history.present, setLayout(history.present.canvases[0], 'logic')), at)
    },
    value,
    selection: () => current.selection,
    saved: () => plainText(history.present.canvases[0].nodes[canvas.rootId].content),
    steps: () => history.past.length,
    history: () => history,
  }
}

describe('commitEdit', () => {
  it('連續打字合成一步；退回與重做時還原內容與游標', () => {
    const e = editor('A')
    e.type('需求分析')
    expect(e.steps()).toBe(1)
    e.undo()
    expect([e.value(), e.saved(), e.selection()]).toEqual(['A', 'A', [1, 1]])
    e.redo()
    expect([e.value(), e.saved(), e.selection()]).toEqual(['A需求分析', 'A需求分析', [5, 5]])
  })

  it('連續刪除合成一步，退回時全部救回', () => {
    const e = editor('需求分析報告')
    e.backspace(5)
    expect([e.value(), e.steps()]).toEqual(['需', 1])
    e.undo()
    expect([e.value(), e.saved()]).toEqual(['需求分析報告', '需求分析報告'])
  })

  it('換行開始新的一步，接著打的字和換行同一步', () => {
    const e = editor()
    e.type('ab')
    e.newline()
    e.type('cd')
    e.newline()
    e.newline()
    expect(e.steps()).toBe(4)
    e.undo()
    e.undo()
    expect(e.value()).toBe('ab\ncd')
    e.undo()
    expect(e.value()).toBe('ab')
  })

  it('打字和刪除互相切換時開始新的一步', () => {
    const e = editor()
    e.type('abc')
    e.backspace(2)
    e.type('x')
    expect(e.steps()).toBe(3)
    e.undo()
    expect(e.value()).toBe('a')
    e.undo()
    expect(e.value()).toBe('abc')
  })

  it('移動游標或選取文字後再輸入，開始新的一步', () => {
    const e = editor()
    e.type('abc')
    e.select(1)
    e.type('x')
    e.select(0, 4)
    e.type('y')
    expect([e.value(), e.steps()]).toEqual(['y', 3])
    e.undo()
    expect([e.value(), e.selection()]).toEqual(['axbc', [0, 4]])
    e.undo()
    expect([e.value(), e.selection()]).toEqual(['abc', [1, 1]])
  })

  it('貼上、縮排等操作各算一步，也不和前後的打字合併', () => {
    const e = editor()
    e.type('foo')
    e.replace('  foo', 5)
    e.paste('甲')
    e.paste('乙')
    e.type('z')
    expect(e.steps()).toBe(5)
    for (let i = 0; i < 4; i++) e.undo()
    expect([e.value(), e.selection()]).toEqual(['foo', [3, 3]])
  })

  it('退回後再輸入，清除下一步，並開始新的一步', () => {
    const e = editor()
    e.type('ab')
    e.newline()
    e.undo()
    e.type('c')
    expect([e.value(), e.steps(), e.history().future.length]).toEqual(['abc', 2, 0])
    e.undo()
    expect(e.value()).toBe('ab')
  })

  it('存檔的內容不變、只有編輯區改變時也算一步，不更新檔案', () => {
    const e = editor()
    e.paste('A\n> 備註')
    const { present } = e.history()
    e.select(1)
    e.newline()
    expect([e.value(), e.steps()]).toEqual(['A\n\n> 備註', 2])
    expect(e.history().present).toBe(present)
    e.undo()
    expect(e.value()).toBe('A\n> 備註')
    expect(e.history().present).toBe(present)
  })

  it('內容沒有變時不新增紀錄', () => {
    const e = editor('A')
    e.replace('A', 0)
    expect(e.steps()).toBe(0)
  })

  it('編輯中只能退到這次編輯剛開始的內容；不同次編輯不合併', () => {
    const e = editor()
    e.setLayout()
    e.type('ab')
    expect(canUndoEditing(e.history(), '第一次')).toBe(true)
    e.undo()
    expect([canUndoEditing(e.history(), '第一次'), canRedoEditing(e.history(), '第一次')]).toEqual([false, true])
    e.redo()
    expect(canUndoEditing(e.history(), '第二次')).toBe(false)
    e.type('c', '第二次')
    expect(e.steps()).toBe(3)
  })
})
