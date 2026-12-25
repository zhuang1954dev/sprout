import { describe, expect, it } from 'vitest'
import type { EditKind, EditState } from '../core/editStep'
import { plainText, textContent } from '../core/content'
import type { NoteTarget } from '../core/note'
import { addRelation, relationsOf } from '../core/relations'
import * as ops from '../core/operations'
import { getAvailableActions } from './availableActions'
import { createEditorStore, currentCanvas, currentFile } from './editorStore'

function setup() {
  const store = createEditorStore(ops.createFile('根', 1))
  const { rootId } = currentCanvas(store.getState())
  const live = () => store.getState().history.present.canvases[0]
  return { store, rootId, shown: () => currentCanvas(store.getState()).nodes[rootId], live: () => live().nodes[rootId], relations: () => relationsOf(live()) }
}

type Store = ReturnType<typeof setup>['store']

/** 模擬編輯區：每次給輸入後的內容，游標在最後 */
function typist(store: Store, target: NoteTarget, initial: string) {
  const state = (text: string): EditState => ({ content: textContent(text), selection: [text.length, text.length] })
  let before = state(initial)
  return (text: string, kind: EditKind = 'other') => {
    const after = state(text)
    store.recordEdit(target, after.content, { kind, before, after })
    before = after
  }
}

describe('編輯中的復原紀錄', () => {
  it('編輯中畫布與存檔的內容不變，結束編輯才更新', () => {
    const { store, rootId, shown, live } = setup()
    const file = currentFile(store.getState())
    store.startEditing(rootId)
    typist(store, { kind: 'node', id: rootId }, '根')('根一')
    expect(currentFile(store.getState())).toBe(file)
    expect(plainText(live().content)).toBe('根一')
    store.updateContentWithNote(rootId, textContent('根一'))
    expect(plainText(shown().content)).toBe('根一')
    expect(store.getState()).toMatchObject({ editingId: null, session: null, settled: null })
  })

  it('結束編輯後依序逐步退回；編輯中設定的樣式依實際順序排列', () => {
    const { store, rootId, shown } = setup()
    store.startEditing(rootId)
    const type = typist(store, { kind: 'node', id: rootId }, '根')
    type('根一')
    store.setStyle({ align: 'left' })
    expect([plainText(shown().content), shown().style.align]).toEqual(['根', 'left'])
    type('根一二')
    store.updateContentWithNote(rootId, textContent('根一二'))
    const seen = [1, 2, 3].map(() => {
      store.undo()
      return [plainText(shown().content), shown().style.align]
    })
    expect(seen).toEqual([['根一', 'left'], ['根一', undefined], ['根', undefined]])
    for (let i = 0; i < 3; i++) store.redo()
    expect([plainText(shown().content), shown().style.align]).toEqual(['根一二', 'left'])
  })

  it('編輯中只能退到進入編輯時的內容，仍在編輯中', () => {
    const { store, rootId, live } = setup()
    store.setStyle({ align: 'left' })
    store.startEditing(rootId)
    typist(store, { kind: 'node', id: rootId }, '根')('根一')
    expect(store.moveEditing('undo')?.edit?.before.selection).toEqual([1, 1])
    expect([plainText(live().content), store.getState().editingId]).toEqual(['根', rootId])
    expect(store.moveEditing('undo')).toBeNull()
    store.moveEditing('redo')
    expect(plainText(live().content)).toBe('根一')
    expect(store.moveEditing('redo')).toBeNull()
  })

  it('沒有輸入時結束編輯不新增紀錄；只改變編輯區的步驟在結束後移除', () => {
    const { store, rootId, live } = setup()
    store.startEditing(rootId)
    store.updateContentWithNote(rootId, textContent('根'))
    expect(store.getState().history.past).toEqual([])
    store.startEditing(rootId)
    const type = typist(store, { kind: 'node', id: rootId }, '根')
    type('根\n> 備註')
    type('根\n\n> 備註')
    expect(store.getState().history.past).toHaveLength(2)
    store.updateContentWithNote(rootId, textContent('根\n\n> 備註'))
    expect(store.getState().history.past).toHaveLength(1)
    expect(plainText(live().note!)).toBe('備註')
  })

  it('刪掉備註後再輸入時保留類型；結束時沒有備註則移除類型，和最後一步一起退回', () => {
    const { store, rootId, shown, live } = setup()
    const target: NoteTarget = { kind: 'node', id: rootId }
    store.updateContentWithNote(rootId, textContent('根\n\n> 甲'))
    store.setNoteType(target, 't1')
    store.startEditing(rootId)
    const type = typist(store, target, '根\n\n> 甲')
    type('根')
    expect([live().note, live().noteType]).toEqual([undefined, 't1'])
    type('根\n\n> 乙')
    expect(live().noteType).toBe('t1')
    type('根')
    store.updateContentWithNote(rootId, textContent('根'))
    expect([shown().note, shown().noteType]).toEqual([undefined, undefined])
    store.undo()
    expect([plainText(shown().note!), shown().noteType]).toEqual(['乙', 't1'])
  })

  it('關聯線標籤：編輯中存檔的內容不變，結束後逐步退回', () => {
    const { store, rootId, relations } = setup()
    store.addChild()
    const child = store.getState().selectedId!
    store.stopEditing()
    const added = addRelation(currentCanvas(store.getState()), rootId, child)
    store.loadFile(ops.replaceCanvas(currentFile(store.getState()), added.canvas))
    const id = added.relationId!
    store.startEditingRelation(id)
    const type = typist(store, { kind: 'relation', id }, '')
    type('支持')
    type('支持\n\n> 備註')
    expect(relationsOf(currentCanvas(store.getState()))[id].label).toBe('')
    store.updateRelationWithNote(id, textContent('支持\n\n> 備註'))
    expect(relationsOf(currentCanvas(store.getState()))[id].label).toBe('支持')
    expect(store.getState()).toMatchObject({ session: null, selectedRelationId: id })
    store.undo()
    expect([relations()[id].label, relations()[id].note]).toEqual(['支持', undefined])
    store.undo()
    expect(relations()[id].label).toBe('')
  })

  it('編輯中改檔名或選取其他節點：檔名保留，已輸入的內容留下', () => {
    const { store, rootId, shown } = setup()
    store.startEditing(rootId)
    typist(store, { kind: 'node', id: rootId }, '根')('根一')
    store.setTitle('新檔名')
    expect([currentFile(store.getState()).title, plainText(shown().content)]).toEqual(['新檔名', '根'])
    store.select(null)
    expect([plainText(shown().content), store.getState().session]).toEqual(['根一', null])
  })

  it('編輯中退到進入編輯時的內容後不能再上一步，結束編輯後可以繼續退回', () => {
    const { store, rootId } = setup()
    const available = () => {
      const { undo, redo } = getAvailableActions(store.getState())
      return [undo, redo]
    }
    store.setStyle({ align: 'left' })
    store.startEditing(rootId)
    expect(available()).toEqual([false, false])
    typist(store, { kind: 'node', id: rootId }, '根')('根一')
    expect(available()).toEqual([true, false])
    store.moveEditing('undo')
    expect(available()).toEqual([false, true])
    store.stopEditing()
    expect(available()).toEqual([true, true])
  })
})
