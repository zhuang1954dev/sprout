import { describe, expect, it } from 'vitest'
import type { MindFile } from '../core/model'
import { createFile, renameCanvas, renameFile } from '../core/operations'
import { HISTORY_LIMIT, canRedo, canUndo, commit, createHistory, redo, undo } from './history'

/** 以畫布名稱代表內容 */
const start = createFile('根')
const named = (file: MindFile, title: string) => renameCanvas(file, file.canvases[0].id, title)
const title = (h: { present: MindFile }) => h.present.canvases[0].title
const at = { canvasId: start.canvases[0].id, nodeId: null }
const a = createHistory(named(start, 'a'))
const next = (h: typeof a, value: string) => commit(h, named(h.present, value), at)

describe('history', () => {
  it('初始狀態不能復原或重做', () => {
    expect(title(a)).toBe('a')
    expect(canUndo(a)).toBe(false)
    expect(canRedo(a)).toBe(false)
  })

  it('commit 後可以復原，復原後可以重做', () => {
    let h = next(a, 'b')
    expect(title(h)).toBe('b')
    h = undo(h)
    expect(title(h)).toBe('a')
    expect(canRedo(h)).toBe(true)
    h = redo(h)
    expect(title(h)).toBe('b')
    expect(canRedo(h)).toBe(false)
  })

  it('多步復原與重做依序進行', () => {
    let h = next(next(next(a, 'b'), 'c'), 'd')
    h = undo(undo(h))
    expect(title(h)).toBe('b')
    h = redo(h)
    expect(title(h)).toBe('c')
  })

  it('復原後再 commit 會清除重做紀錄', () => {
    let h = next(next(a, 'b'), 'c')
    h = next(undo(h), 'x')
    expect(title(h)).toBe('x')
    expect(canRedo(h)).toBe(false)
    expect(title(undo(h))).toBe('b')
  })

  it('commit 相同物件時不新增紀錄；只改檔名時更新檔案但不新增紀錄', () => {
    expect(commit(a, a.present, at)).toBe(a)
    const renamed = commit(a, renameFile(a.present, '新檔名'), at)
    expect(renamed.present.title).toBe('新檔名')
    expect(canUndo(renamed)).toBe(false)
  })

  it('沒有紀錄時復原與重做回傳原歷程', () => {
    expect(undo(a)).toBe(a)
    expect(redo(a)).toBe(a)
  })

  it(`最多保留 ${HISTORY_LIMIT} 步`, () => {
    let h = a
    for (let i = 1; i <= HISTORY_LIMIT + 5; i++) h = next(h, `${i}`)
    expect(h.past).toHaveLength(HISTORY_LIMIT)
    while (canUndo(h)) h = undo(h)
    expect(title(h)).toBe('5')
  })
})
