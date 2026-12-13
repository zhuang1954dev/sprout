import { describe, expect, it } from 'vitest'
import { addChild, createFile, replaceCanvas } from '../core/operations'
import { getAvailableActions, getNoteDisplayActions } from './availableActions'
import { createEditorStore, currentFile } from './editorStore'

function setup() {
  const base = createFile('主題')
  let file = base.canvases[0]
  const root = file.rootId
  let r = addChild(file, root)
  file = r.canvas
  const a = r.nodeId!
  r = addChild(file, a)
  file = r.canvas
  const a1 = r.nodeId!
  return { store: createEditorStore(replaceCanvas(base, file)), root, a, a1 }
}

const actions = (store: ReturnType<typeof setup>['store']) => getAvailableActions(store.getState())

describe('getAvailableActions', () => {
  it('沒有選取時只能復原／重做（依歷程）', () => {
    const { store } = setup()
    store.select(null)
    expect(actions(store)).toEqual({
      addChild: false,
      addSibling: false,
      delete: false,
      addRelation: false,
      connecting: false,
      moveUp: false,
      moveDown: false,
      moveTo: false,
      toggleCollapse: false,
      collapsed: false,
      expandAll: false,
      collapseAll: true,
      undo: false,
      redo: false,
    })
  })

  it('選取關聯線時只能刪除與復原／重做', () => {
    const { store, root, a1 } = setup()
    store.select(root)
    store.startConnecting()
    expect(actions(store).connecting).toBe(true)
    store.connectTo(a1)
    const result = actions(store)
    expect(result.delete).toBe(true)
    expect(result.addChild).toBe(false)
    expect(result.addRelation).toBe(false)
    expect(result.connecting).toBe(false)
  })

  it('多選時上移／下移、搬到…停用；選取含非根節點時可以刪除', () => {
    const { store, root, a, a1 } = setup()
    store.select(a1)
    expect(actions(store).moveTo).toBe(true)
    store.toggleSelect(a)
    expect(actions(store)).toMatchObject({ moveUp: false, moveDown: false, moveTo: false, delete: true })
    store.select(root)
    store.toggleSelect(a)
    store.toggleSelect(a)
    expect(actions(store).delete).toBe(false)
  })

  it('選取根節點時只能新增子節點', () => {
    const { store, root } = setup()
    store.select(root)
    expect(actions(store)).toMatchObject({
      addChild: true,
      addSibling: false,
      delete: false,
      toggleCollapse: false,
    })
  })

  it('選取有子節點的一般節點時全部可用', () => {
    const { store, a } = setup()
    store.select(a)
    expect(actions(store)).toMatchObject({
      addChild: true,
      addSibling: true,
      delete: true,
      toggleCollapse: true,
      collapsed: false,
    })
  })

  it('依同層位置決定能否上移／下移', () => {
    const { store, root, a } = setup()
    store.select(root)
    expect(actions(store)).toMatchObject({ moveUp: false, moveDown: false })
    store.select(a)
    expect(actions(store)).toMatchObject({ moveUp: false, moveDown: false })
    store.addSibling()
    const b = store.getState().selectedId!
    store.stopEditing()
    expect(actions(store)).toMatchObject({ moveUp: true, moveDown: false })
    store.select(a)
    expect(actions(store)).toMatchObject({ moveUp: false, moveDown: true })
    expect(b).not.toBe(a)
  })

  it('沒有子節點時不能收合', () => {
    const { store, a1 } = setup()
    store.select(a1)
    expect(actions(store).toggleCollapse).toBe(false)
  })

  it('收合後 collapsed 為 true', () => {
    const { store, a } = setup()
    store.setCollapsed(a, true)
    store.select(a)
    expect(actions(store)).toMatchObject({ toggleCollapse: true, collapsed: true })
  })

  it('依歷程決定能否復原與重做', () => {
    const { store, a } = setup()
    store.select(a)
    store.addChild()
    expect(actions(store)).toMatchObject({ undo: true, redo: false })
    store.undo()
    expect(actions(store)).toMatchObject({ undo: false, redo: true })
  })

  it('全部展開／全部收合依是否有節點會改變', () => {
    const { store } = setup()
    expect(actions(store)).toMatchObject({ expandAll: false, collapseAll: true })
    store.setAllCollapsed(true)
    expect(actions(store)).toMatchObject({ expandAll: true, collapseAll: false })
  })
})

describe('getNoteDisplayActions', () => {
  const settings = { untyped: { expanded: false, style: {} }, types: [], updatedAt: 1 }

  it('沒有備註時全部停用', () => {
    const { store, a } = setup()
    store.select(a)
    expect(getNoteDisplayActions(store.getState(), settings)).toEqual({
      toggle: false,
      shown: false,
      showSubtree: false,
      hideSubtree: false,
      showAll: false,
      hideAll: false,
    })
  })

  it('依選取項目與子節點的備註狀態啟用', () => {
    const { store: base, a, a1, root } = setup()
    const store = createEditorStore(currentFile(base.getState()), { noteTypes: () => settings })
    store.setNote({ kind: 'node', id: a1 }, [{ type: 'text', text: '說明' }])
    store.select(a)
    expect(getNoteDisplayActions(store.getState(), settings)).toMatchObject({ toggle: false, showSubtree: true, hideSubtree: false, showAll: true })
    store.setSubtreeNoteShown(true)
    expect(getNoteDisplayActions(store.getState(), settings)).toMatchObject({ showSubtree: false, hideSubtree: true, hideAll: true })
    store.select(a1)
    expect(getNoteDisplayActions(store.getState(), settings)).toMatchObject({ toggle: true, shown: true })
    store.select(root)
    expect(getNoteDisplayActions(store.getState(), settings)).toMatchObject({ toggle: false, hideSubtree: true })
  })
})
