import { describe, expect, it } from 'vitest'
import type { EditKind, EditState } from '../core/editStep'
import { plainText, textContent } from '../core/content'
import type { NoteTarget } from '../core/note'
import { addRelation, relationsOf } from '../core/relations'
import * as ops from '../core/operations'
import { getAvailableActions } from './availableActions'
import { replaceAll } from './documentTestUtils'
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

  it('結束編輯時網址補上 https://，併入最後一步，畫布名稱用顯示文字', () => {
    const { store, rootId, shown } = setup()
    store.startEditing(rootId)
    typist(store, { kind: 'node', id: rootId }, '根')('[說明](google.com)')
    const steps = store.getState().history.past.length
    store.updateContentWithNote(rootId, textContent('[說明](google.com)'))
    expect(plainText(shown().content)).toBe('[說明](https://google.com)')
    expect(currentCanvas(store.getState()).title).toBe('說明')
    expect(store.getState().history.past).toHaveLength(steps)
    store.undo()
    expect(plainText(shown().content)).toBe('根')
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

describe('編輯中使用編輯面板以外的功能', () => {
  /** 根節點底下有甲（含子節點）與乙，正在編輯甲並輸入「甲一」 */
  function editing() {
    const { store, rootId } = setup()
    const add = (parent: string, text: string) => {
      store.select(parent)
      store.addChild()
      const id = store.getState().selectedId!
      store.updateContent(id, textContent(text))
      return id
    }
    const a = add(rootId, '甲')
    const a1 = add(a, '甲之子')
    const b = add(rootId, '乙')
    store.startEditing(a)
    typist(store, { kind: 'node', id: a }, '甲')('甲一')
    const text = (id: string) => plainText(currentCanvas(store.getState()).nodes[id].content)
    const isEditing = (id: string) => store.getState().editingId === id && store.getState().session?.target.id === id
    return { store, rootId, a, a1, b, text, isEditing }
  }

  it('保存內容後仍在編輯，仍可退回到進入編輯時的內容', () => {
    const { store, a, text, isEditing } = editing()
    expect(text(a)).toBe('甲')
    store.saveEditing()
    expect([text(a), isEditing(a)]).toEqual(['甲一', true])
    expect(store.moveEditing('undo')).not.toBeNull()
    expect(plainText(store.getState().history.present.canvases[0].nodes[a].content)).toBe('甲')
    expect(store.moveEditing('undo')).toBeNull()
  })

  it('收合其他節點、切換版面、貼標籤、移動節點、改畫布名稱：內容已保存，仍在編輯甲', () => {
    const operations: ((s: ReturnType<typeof editing>) => void)[] = [
      ({ store, a }) => store.setCollapsed(a, true),
      ({ store }) => store.setAllCollapsed(true),
      ({ store }) => store.setLayout('logic'),
      ({ store, a }) => store.addTag(a, '重要', '#ff0000'),
      ({ store, b, rootId }) => store.moveNode(b, rootId, 0),
      ({ store }) => store.renameCanvas(store.getState().canvasId, '第一章'),
    ]
    for (const run of operations) {
      const s = editing()
      run(s)
      expect([s.text(s.a), s.isEditing(s.a), s.store.getState().selectedId]).toEqual(['甲一', true, s.a])
    }
  })

  it('收合上層而看不到編輯中的節點時，保存內容並結束編輯', () => {
    const { store, a, a1, text } = editing()
    store.startEditing(a1)
    typist(store, { kind: 'node', id: a1 }, '甲之子')('子')
    store.setCollapsed(a, true)
    expect(store.getState()).toMatchObject({ editingId: null, session: null, selectedId: a })
    expect(text(a1)).toBe('子')
  })

  it('編輯中建立關聯線：留在原本的節點，不改選新的線；沒有在編輯時選取新的線', () => {
    const { store, a, b, text, isEditing } = editing()
    store.startConnecting()
    expect([store.getState().connecting, isEditing(a)]).toEqual([true, true])
    store.connectTo(b)
    expect(store.getState()).toMatchObject({ connecting: false, selectedId: a, selectedRelationId: null })
    expect([text(a), isEditing(a)]).toEqual(['甲一', true])
    const [line] = Object.values(relationsOf(currentCanvas(store.getState())))
    expect([line.sourceId, line.targetId]).toEqual([a, b])
    store.stopEditing()
    store.select(b)
    store.startConnecting()
    store.connectTo(a)
    expect(store.getState()).toMatchObject({ selectedId: null, session: null })
  })

  it('編輯根節點時改畫布名稱，之後輸入不會改掉名稱', () => {
    const { store, rootId } = setup()
    store.startEditing(rootId)
    const type = typist(store, { kind: 'node', id: rootId }, '根')
    type('專')
    store.renameCanvas(store.getState().canvasId, '第一章')
    type('專案')
    store.updateContentWithNote(rootId, textContent('專案'))
    expect(currentCanvas(store.getState()).title).toBe('第一章')
  })
})

describe('畫布名稱跟隨根節點', () => {
  const titles = (store: Store) => [currentCanvas(store.getState()).title, store.getState().history.present.canvases[0].title]

  it('完成編輯才改名，上一步與下一步時名稱和根節點一起還原', () => {
    const { store, rootId, shown } = setup()
    store.startEditing(rootId)
    const type = typist(store, { kind: 'node', id: rootId }, '根')
    type('', 'delete')
    type('專', 'insert')
    type('專案', 'insert')
    expect(titles(store)[0]).toBe('畫布 1')
    store.setStyle({ align: 'left' })
    expect(titles(store)[0]).toBe('畫布 1')
    store.updateContentWithNote(rootId, textContent('專案'))
    expect(titles(store)).toEqual(['專案', '專案'])
    const seen = [1, 2, 3].map(() => {
      store.undo()
      return [currentCanvas(store.getState()).title, plainText(shown().content)]
    })
    expect(seen).toEqual([['專案', '專案'], ['畫布 1', ''], ['畫布 1', '根']])
    for (let i = 0; i < 3; i++) store.redo()
    expect(titles(store)[0]).toBe('專案')
  })

  it('退回到編輯途中的一步後再修改，仍繼續自動改名', () => {
    const { store, rootId } = setup()
    store.updateContent(rootId, textContent('專案'))
    store.startEditing(rootId)
    const type = typist(store, { kind: 'node', id: rootId }, '專案')
    type('', 'delete')
    type('規劃', 'insert')
    store.updateContentWithNote(rootId, textContent('規劃'))
    store.undo()
    expect(titles(store)[0]).toBe('畫布 1')
    store.updateContent(rootId, textContent('新規劃'))
    expect(titles(store)[0]).toBe('新規劃')
  })

  it('手動改過的名稱與子節點的修改不影響畫布名稱', () => {
    const { store, rootId } = setup()
    store.renameCanvas(store.getState().canvasId, '第一章')
    store.updateContent(rootId, textContent('專案'))
    expect(titles(store)[0]).toBe('第一章')
    store.renameCanvas(store.getState().canvasId, '專案')
    store.addChild()
    store.updateContent(store.getState().selectedId!, textContent('子'))
    expect(titles(store)[0]).toBe('專案')
    store.updateContent(rootId, textContent('專案二'))
    expect(titles(store)[0]).toBe('專案二')
  })

  it('套用 Markdown 時改名，和套用算同一步', () => {
    const { store } = setup()
    replaceAll(store, { content: textContent('**專案**'), children: [] } as unknown as Parameters<typeof replaceAll>[1])
    expect(titles(store)[0]).toBe('專案')
    store.undo()
    expect(titles(store)[0]).toBe('畫布 1')
  })
})
