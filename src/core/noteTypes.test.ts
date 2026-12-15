import { describe, expect, it } from 'vitest'
import type { NoteTypeSettings } from './noteTypes'
import {
  addNoteType,
  DEFAULT_NOTE_TYPE_SETTINGS,
  noteTypeOf,
  parseNoteTypeSettings,
  removeNoteType,
  renameNoteType,
  setNoteTypeStyle,
  noteTypeStyleOf,
} from './noteTypes'

function withTypes(...names: string[]): NoteTypeSettings {
  return names.reduce((settings, name, i) => {
    const result = addNoteType(settings, name, 1, `t${i + 1}`)
    if (!result.ok) throw new Error(result.reason)
    return result.settings
  }, DEFAULT_NOTE_TYPE_SETTINGS)
}

describe('noteTypes', () => {
  it('新增類型加在最後，名稱去掉前後空白', () => {
    const result = addNoteType(withTypes('說明'), '  待辦 事項 ', 5, 'x')
    expect(result).toEqual({
      ok: true,
      settings: {
        untyped: { style: {} },
        types: [
          { id: 't1', name: '說明', style: {} },
          { id: 'x', name: '待辦 事項', style: {} },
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
    const settings = withTypes('說明')
    const removed = removeNoteType(settings, 't1', 3)
    expect(removed.types).toEqual([])
    expect(removed.updatedAt).toBe(3)
    expect(noteTypeOf(removed, 't1')).toBeUndefined()
    expect(removeNoteType(removed, 't1', 4)).toBe(removed)
  })

  it('解析外部資料：略過不正確或重複的類型', () => {
    expect(
      parseNoteTypeSettings({
        untyped: { style: {} },
        types: [
          { id: 'a', name: '說明', style: {} },
          { id: 'a', name: '重複 ID', style: {} },
          { id: 'b', name: '說明', style: {} },
          { id: 'c', name: '', style: {} },
          { id: 'd', name: 3 },
          null,
          { id: 'e', name: '待辦', style: {} },
        ],
        updatedAt: 9,
      }),
    ).toEqual({
      untyped: { style: {} },
      types: [
        { id: 'a', name: '說明', style: {} },
        { id: 'e', name: '待辦', style: {} },
      ],
      updatedAt: 9,
    })
  })

  it('解析外部資料：格式不正確時為 undefined', () => {
    expect(parseNoteTypeSettings(undefined)).toBeUndefined()
    expect(parseNoteTypeSettings({ untyped: { style: {} }, types: [] })).toBeUndefined()
    expect(parseNoteTypeSettings({ untyped: null, types: [], updatedAt: 1 })).toBeUndefined()
    expect(parseNoteTypeSettings({ untyped: { style: {} }, types: {}, updatedAt: 1 })).toBeUndefined()
  })
})

describe('備註類型樣式', () => {
  it('修改類型與無類型的樣式；undefined 回到預設；沒有變化時回傳原設定', () => {
    const settings = withTypes('待辦')
    const red = setNoteTypeStyle(settings, 't1', { borderColor: '#e53e3e' }, 5)
    expect(noteTypeStyleOf(red, 't1')).toEqual({ borderColor: '#e53e3e' })
    expect(red.updatedAt).toBe(5)
    expect(setNoteTypeStyle(red, 't1', { borderColor: '#e53e3e' }, 6)).toBe(red)
    expect(noteTypeStyleOf(setNoteTypeStyle(red, 't1', { borderColor: undefined }, 6), 't1')).toEqual({})
    const untyped = setNoteTypeStyle(settings, null, { fontSize: 16 }, 7)
    expect(untyped.untyped.style).toEqual({ fontSize: 16 })
    expect(setNoteTypeStyle(settings, 'missing', { fontSize: 16 }, 7)).toBe(settings)
  })

  it('類型不存在時用無類型的樣式', () => {
    const settings = setNoteTypeStyle(withTypes('待辦'), null, { background: '#eeeeee' }, 2)
    expect(noteTypeStyleOf(settings, undefined)).toEqual({ background: '#eeeeee' })
    expect(noteTypeStyleOf(settings, 'deleted')).toEqual({ background: '#eeeeee' })
    expect(noteTypeStyleOf(settings, 't1')).toEqual({})
  })

  it('讀取外部資料時樣式只保留合法欄位，沒有樣式時為空', () => {
    const parsed = parseNoteTypeSettings({
      untyped: { style: { fontSize: 16, shape: 'star' } },
      types: [
        { id: 'a', name: '說明', style: { background: '#ffffff', borderWidth: 9 } },
        { id: 'b', name: '待辦' },
      ],
      updatedAt: 3,
    })!
    expect(parsed.untyped.style).toEqual({ fontSize: 16 })
    expect(parsed.types.map((type) => type.style)).toEqual([{ background: '#ffffff' }, {}])
    expect(parsed.updatedAt).toBe(3)
  })
})
