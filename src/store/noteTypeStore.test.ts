import { describe, expect, it } from 'vitest'
import type { NoteTypeSettings } from '../core/noteTypes'
import { DEFAULT_NOTE_TYPE_SETTINGS } from '../core/noteTypes'
import { createNoteTypeStore } from './noteTypeStore'

function memoryStorage(initial?: unknown) {
  let saved = initial as NoteTypeSettings | undefined
  return {
    getNoteTypes: async () => saved,
    saveNoteTypes: async (settings: NoteTypeSettings) => {
      saved = settings
    },
    saved: () => saved,
  }
}

describe('noteTypeStore', () => {
  it('沒有設定時只有無類型，不預設展開', async () => {
    const store = createNoteTypeStore(memoryStorage())
    await store.load()
    expect(store.getState()).toBe(DEFAULT_NOTE_TYPE_SETTINGS)
  })

  it('新增、改名、預設展開後存到本機，重新載入仍是修改後的值', async () => {
    const storage = memoryStorage()
    const store = createNoteTypeStore(storage, () => 10)
    expect(store.add('說明')).toBeNull()
    const id = store.getState().types[0].id
    expect(store.rename(id, '備忘')).toBeNull()
    store.setExpanded(id, true)
    store.setExpanded(null, true)
    const reopened = createNoteTypeStore(storage)
    await reopened.load()
    expect(reopened.getState()).toEqual({ untyped: { expanded: true, style: {} }, types: [{ id, name: '備忘', expanded: true, style: {} }], updatedAt: 10 })
  })

  it('名稱不正確或重複時回傳原因，不儲存', () => {
    const storage = memoryStorage()
    const store = createNoteTypeStore(storage, () => 10)
    store.add('說明')
    const saved = storage.saved()
    expect(store.add(' 說明 ')).toBe('duplicate')
    expect(store.add('')).toBe('invalid')
    expect(store.rename(store.getState().types[0].id, '  ')).toBe('invalid')
    expect(storage.saved()).toBe(saved)
  })

  it('刪除類型後存到本機', () => {
    const storage = memoryStorage()
    const store = createNoteTypeStore(storage, () => 10)
    store.add('說明')
    store.remove(store.getState().types[0].id)
    expect(storage.saved()?.types).toEqual([])
  })

  it('本機資料不正確時使用預設', async () => {
    const store = createNoteTypeStore(memoryStorage({ types: 'x' }))
    await store.load()
    expect(store.getState()).toBe(DEFAULT_NOTE_TYPE_SETTINGS)
  })

  it('其他裝置的設定比目前新才套用並存到本機', () => {
    const storage = memoryStorage()
    const store = createNoteTypeStore(storage, () => 10)
    store.add('說明')
    const older = { untyped: { expanded: true, style: {} }, types: [], updatedAt: 5 }
    store.applyRemote(older)
    expect(store.getState().types).toHaveLength(1)
    const newer = { ...older, updatedAt: 20 }
    store.applyRemote(newer)
    expect(store.getState()).toBe(newer)
    expect(storage.saved()).toBe(newer)
  })

  it('修改類型樣式後儲存；預覽只更新畫面不儲存，之後設定以預覽前為基準', () => {
    const storage = memoryStorage()
    const store = createNoteTypeStore(storage, () => 10)
    store.setExpanded(null, true)
    const saved = storage.saved()
    store.previewStyle(null, { background: '#ffffff' })
    expect(store.getState().untyped.style).toEqual({ background: '#ffffff' })
    expect(storage.saved()).toBe(saved)
    store.setStyle(null, { background: '#eeeeee' })
    expect(storage.saved()!.untyped.style).toEqual({ background: '#eeeeee' })
  })

  it('預覽後選回原本的值時回到預覽前的設定，不儲存', () => {
    const storage = memoryStorage()
    const store = createNoteTypeStore(storage, () => 10)
    store.add('待辦')
    const before = store.getState()
    const id = before.types[0].id
    store.previewStyle(id, { color: '#000000' })
    store.setStyle(id, { color: undefined })
    expect(store.getState()).toBe(before)
    expect(storage.saved()).toBe(before)
  })
})
