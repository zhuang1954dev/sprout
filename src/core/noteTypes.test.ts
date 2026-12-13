import { describe, expect, it } from 'vitest'
import type { NoteTypeSettings } from './noteTypes'
import {
  addNoteType,
  DEFAULT_NOTE_TYPE_SETTINGS,
  isNoteTypeExpanded,
  noteTypeOf,
  parseNoteTypeSettings,
  removeNoteType,
  renameNoteType,
  setNoteTypeExpanded,
} from './noteTypes'

function withTypes(...names: string[]): NoteTypeSettings {
  return names.reduce((settings, name, i) => {
    const result = addNoteType(settings, name, 1, `t${i + 1}`)
    if (!result.ok) throw new Error(result.reason)
    return result.settings
  }, DEFAULT_NOTE_TYPE_SETTINGS)
}

describe('noteTypes', () => {
  it('新增類型加在最後，名稱去掉前後空白，預設不展開', () => {
    const result = addNoteType(withTypes('說明'), '  待辦 事項 ', 5, 'x')
    expect(result).toEqual({
      ok: true,
      settings: {
        untyped: { expanded: false },
        types: [
          { id: 't1', name: '說明', expanded: false },
          { id: 'x', name: '待辦 事項', expanded: false },
        ],
        updatedAt: 5,
      },
    })
  })

  it('名稱空白或超過 20 個字時不能新增', () => {
    expect(addNoteType(DEFAULT_NOTE_TYPE_SETTINGS, '   ', 1)).toEqual({ ok: false, reason: 'invalid' })
    expect(addNoteType(DEFAULT_NOTE_TYPE_SETTINGS, '字'.repeat(21), 1)).toEqual({ ok: false, reason: 'invalid' })
    expect(addNoteType(DEFAULT_NOTE_TYPE_SETTINGS, '字'.repeat(20), 1).ok).toBe(true)
  })

  it('名稱重複（不分大小寫）時不能新增', () => {
    expect(addNoteType(withTypes('TODO'), 'todo', 2)).toEqual({ ok: false, reason: 'duplicate' })
  })

  it('改名：檢查名稱，可以只改大小寫，名稱沒變時不更新', () => {
    const settings = withTypes('說明', 'todo')
    expect(renameNoteType(settings, 't1', 'TODO', 3)).toEqual({ ok: false, reason: 'duplicate' })
    expect(renameNoteType(settings, 't1', '', 3)).toEqual({ ok: false, reason: 'invalid' })
    const upper = renameNoteType(settings, 't2', 'TODO', 3)
    expect(upper.ok && noteTypeOf(upper.settings, 't2')?.name).toBe('TODO')
    expect(renameNoteType(settings, 't1', ' 說明 ', 3)).toEqual({ ok: true, settings })
    expect(renameNoteType(settings, 'missing', '新', 3)).toEqual({ ok: true, settings })
  })

  it('刪除類型後，記錄這個類型的備註視為無類型', () => {
    const settings = setNoteTypeExpanded(withTypes('說明'), 't1', true, 2)
    expect(isNoteTypeExpanded(settings, 't1')).toBe(true)
    const removed = removeNoteType(settings, 't1', 3)
    expect(removed.types).toEqual([])
    expect(removed.updatedAt).toBe(3)
    expect(noteTypeOf(removed, 't1')).toBeUndefined()
    expect(isNoteTypeExpanded(removed, 't1')).toBe(false)
    expect(removeNoteType(removed, 't1', 4)).toBe(removed)
  })

  it('預設展開：類型與無類型各自設定，沒有改變時回傳原設定', () => {
    const settings = withTypes('說明')
    const untyped = setNoteTypeExpanded(settings, null, true, 2)
    expect(isNoteTypeExpanded(untyped, undefined)).toBe(true)
    expect(isNoteTypeExpanded(untyped, 't1')).toBe(false)
    expect(setNoteTypeExpanded(untyped, null, true, 3)).toBe(untyped)
    expect(setNoteTypeExpanded(settings, 't1', false, 3)).toBe(settings)
    expect(setNoteTypeExpanded(settings, 'missing', true, 3)).toBe(settings)
  })

  it('解析外部資料：略過不正確或重複的類型', () => {
    expect(
      parseNoteTypeSettings({
        untyped: { expanded: true },
        types: [
          { id: 'a', name: '說明', expanded: true },
          { id: 'a', name: '重複 ID', expanded: false },
          { id: 'b', name: '說明', expanded: false },
          { id: 'c', name: '', expanded: false },
          { id: 'd', name: '待辦', expanded: 'yes' },
          null,
          { id: 'e', name: '待辦', expanded: false },
        ],
        updatedAt: 9,
      }),
    ).toEqual({
      untyped: { expanded: true },
      types: [
        { id: 'a', name: '說明', expanded: true },
        { id: 'e', name: '待辦', expanded: false },
      ],
      updatedAt: 9,
    })
  })

  it('解析外部資料：格式不正確時為 undefined', () => {
    expect(parseNoteTypeSettings(undefined)).toBeUndefined()
    expect(parseNoteTypeSettings({ untyped: { expanded: false }, types: [] })).toBeUndefined()
    expect(parseNoteTypeSettings({ untyped: {}, types: [], updatedAt: 1 })).toBeUndefined()
    expect(parseNoteTypeSettings({ untyped: { expanded: false }, types: {}, updatedAt: 1 })).toBeUndefined()
  })
})
