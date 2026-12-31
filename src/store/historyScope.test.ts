import { describe, expect, it } from 'vitest'
import { DEFAULT_PALETTE } from '../core/palette'
import { createFile } from '../core/operations'
import { createEditorStore } from './editorStore'
import { createHistoryScope } from './historyScope'

describe('createHistoryScope', () => {
  it('只能退回建立之後的修改；退完後再重做', () => {
    const store = createEditorStore(createFile('根'))
    const root = store.getState().selectedId!
    store.addTag(root, '待辦', DEFAULT_PALETTE.dark[1])
    const tagId = Object.keys(store.getState().history.present.tags!)[0]
    const scope = createHistoryScope(store.getState().history)
    const can = () => [scope.canUndo(store.getState().history), scope.canRedo(store.getState().history)]
    expect(can()).toEqual([false, false])

    store.recolorTag(tagId, '#123456')
    expect(can()).toEqual([true, false])
    store.undo()
    expect(can()).toEqual([false, true])
    store.redo()
    expect(can()).toEqual([true, false])
  })

  it('建立之前退回的修改不能重做', () => {
    const store = createEditorStore(createFile('根'))
    store.addTag(store.getState().selectedId!, '待辦', DEFAULT_PALETTE.dark[1])
    store.undo()
    const scope = createHistoryScope(store.getState().history)
    expect(scope.canRedo(store.getState().history)).toBe(false)
  })
})
