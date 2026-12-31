import { describe, expect, it, vi } from 'vitest'
import { addChild, createFile, replaceCanvas } from '../core/operations'
import type { ClipNode } from '../core/clipboardTree'
import { createEditorStore, currentCanvas, currentFile } from './editorStore'
import { relationsOf } from '../core/relations'
import { defaultTagTypeId, GENERAL_TAG_TYPE_ID, tagTypesOf } from '../core/tagTypes'

function setup() {
  const base = createFile('主題')
  let file = base.canvases[0]
  const root = file.rootId
  let r = addChild(file, root)
  file = r.canvas
  const a = r.nodeId!
  r = addChild(file, root)
  file = r.canvas
  const b = r.nodeId!
  r = addChild(file, a)
  file = r.canvas
  const a1 = r.nodeId!
  const store = createEditorStore(replaceCanvas(base, file))
  return { store, root, a, b, a1 }
}

const file = (store: ReturnType<typeof setup>['store']) => currentCanvas(store.getState())

/** 去掉修改時間，只比內容（復原與重做會更新修改時間） */
const contentOf = (value: unknown): unknown => JSON.parse(JSON.stringify(value, (key, v) => (key === 'updatedAt' ? undefined : v)))

describe('editorStore', () => {
  it('初始選取根節點', () => {
    const { store, root } = setup()
    expect(store.getState().selectedId).toBe(root)
    expect(store.getState().editingId).toBeNull()
  })

  it('狀態改變時通知訂閱者，取消訂閱後不再通知', () => {
    const { store, a } = setup()
    const listener = vi.fn()
    const unsubscribe = store.subscribe(listener)
    store.select(a)
    expect(listener).toHaveBeenCalledTimes(1)
    unsubscribe()
    store.select(null)
    expect(listener).toHaveBeenCalledTimes(1)
  })

  it('addChild 新增子節點並選取、進入編輯', () => {
    const { store, a, a1 } = setup()
    store.select(a)
    store.addChild()
    const children = file(store).nodes[a].children
    expect(children).toHaveLength(2)
    expect(children[0]).toBe(a1)
    expect(store.getState().selectedId).toBe(children[1])
    expect(store.getState().editingId).toBe(children[1])
  })

  it('addChild 會展開收合的節點', () => {
    const { store, a } = setup()
    store.setCollapsed(a, true)
    store.select(a)
    store.addChild()
    expect(file(store).nodes[a].collapsed).toBe(false)
  })

  it('addSibling 新增同層節點；根節點不動作', () => {
    const { store, root, a, b } = setup()
    store.addSibling()
    expect(file(store).nodes[root].children).toEqual([a, b])
    store.select(a)
    store.addSibling()
    const children = file(store).nodes[root].children
    expect(children).toHaveLength(3)
    expect(children[1]).toBe(store.getState().selectedId)
  })

  it('deleteSelected 刪除後選取下一個、上一個，最後是父節點', () => {
    const { store, root, a, b, a1 } = setup()
    store.select(a)
    store.deleteSelected()
    expect(store.getState().selectedId).toBe(b)
    store.select(a1)
    store.undo()
    store.select(b)
    store.deleteSelected()
    expect(store.getState().selectedId).toBe(a)
    store.deleteSelected()
    expect(store.getState().selectedId).toBe(root)
  })

  it('deleteSelected(true) 刪除後選取上一個，沒有就選父節點', () => {
    const { store, root, a, b } = setup()
    store.select(b)
    store.deleteSelected(true)
    expect(store.getState().selectedId).toBe(a)
    store.deleteSelected(true)
    expect(store.getState().selectedId).toBe(root)
  })

  it('不能刪除根節點', () => {
    const { store, root } = setup()
    store.select(root)
    const before = store.getState()
    store.deleteSelected()
    expect(store.getState()).toBe(before)
  })

  it('updateContent 修改內容並結束編輯；內容相同只結束編輯', () => {
    const { store, a } = setup()
    store.startEditing(a)
    store.updateContent(a, [{ type: 'text', text: '新文字' }])
    expect(file(store).nodes[a].content).toEqual([{ type: 'text', text: '新文字' }])
    expect(store.getState().editingId).toBeNull()
    const historyBefore = store.getState().history
    store.startEditing(a)
    store.updateContent(a, [{ type: 'text', text: '新文字' }])
    expect(store.getState().history).toBe(historyBefore)
    expect(store.getState().editingId).toBeNull()
  })

  it('updateContentWithNote 把 > 行存成備註，節點文字與備註一起一步復原', () => {
    const { store, a } = setup()
    const before = file(store).nodes[a].content
    store.startEditing(a)
    store.updateContentWithNote(a, [{ type: 'text', text: '新文字\n\n> 訪談' }])
    expect(file(store).nodes[a]).toMatchObject({ content: [{ type: 'text', text: '新文字' }], note: [{ type: 'text', text: '訪談' }] })
    expect(store.getState().editingId).toBeNull()
    store.undo()
    expect(file(store).nodes[a].content).toEqual(before)
    expect(file(store).nodes[a].note).toBeUndefined()
  })

  it('moveSelected 與同層前後交換，一步復原；到頭時不動', () => {
    const { store, root } = setup()
    const [first, second] = file(store).nodes[root].children
    store.select(second)
    store.moveSelected(-1)
    expect(file(store).nodes[root].children).toEqual([second, first])
    const history = store.getState().history
    store.moveSelected(-1)
    expect(store.getState().history).toBe(history)
    store.moveSelected(1)
    expect(file(store).nodes[root].children).toEqual([first, second])
    store.moveSelected(1)
    expect(file(store).nodes[root].children).toEqual([first, second])
    store.undo()
    expect(file(store).nodes[root].children).toEqual([second, first])
    store.select(root)
    store.moveSelected(1)
    expect(file(store).nodes[root].children).toEqual([second, first])
  })

  it('moveNode 改變父節點', () => {
    const { store, root, a, b } = setup()
    store.moveNode(b, a, 0)
    expect(file(store).nodes[a].children[0]).toBe(b)
    expect(file(store).nodes[root].children).toEqual([a])
  })

  it('moveNode 移到收合的節點底下時一起展開，一步復原', () => {
    const { store, root, a, b } = setup()
    store.setCollapsed(a, true)
    store.moveNode(b, a, 1)
    expect(file(store).nodes[a].collapsed).toBe(false)
    expect(file(store).nodes[a].children[1]).toBe(b)
    store.undo()
    expect(file(store).nodes[a].collapsed).toBe(true)
    expect(file(store).nodes[root].children).toEqual([a, b])
  })

  it('moveNode 不合法時不展開也不新增紀錄', () => {
    const { store, a, a1 } = setup()
    store.setCollapsed(a1, true)
    const before = store.getState().history
    store.moveNode(a, a1, 0)
    expect(store.getState().history).toBe(before)
  })

  it('收合後選取的節點被隱藏時改選收合的節點', () => {
    const { store, a, a1 } = setup()
    store.select(a1)
    store.setCollapsed(a, true)
    expect(store.getState().selectedId).toBe(a)
  })

  it('所有編輯操作都能復原與重做', () => {
    const { store, a, b } = setup()
    const original = file(store)
    store.select(a)
    store.addChild()
    store.updateContent(store.getState().selectedId!, [{ type: 'text', text: 'x' }])
    store.moveNode(b, a, 0)
    store.setCollapsed(a, true)
    store.select(b)
    store.deleteSelected()
    const last = file(store)
    for (let i = 0; i < 5; i++) store.undo()
    expect(contentOf(file(store))).toEqual(contentOf(original))
    for (let i = 0; i < 5; i++) store.redo()
    expect(contentOf(file(store))).toEqual(contentOf(last))
  })

  it('復原後選取的節點不存在時改選根節點', () => {
    const { store, root } = setup()
    store.addChild()
    store.undo()
    expect(store.getState().selectedId).toBe(root)
    expect(store.getState().editingId).toBeNull()
  })

  it('沒有選取時新增與刪除不動作', () => {
    const { store } = setup()
    store.select(null)
    const before = store.getState()
    store.addChild()
    store.addSibling()
    store.deleteSelected()
    expect(store.getState()).toBe(before)
  })

  it('loadFile 開啟另一個檔案並重設復原紀錄與選取', () => {
    const { store, a } = setup()
    store.select(a)
    store.addChild()
    const other = createFile('另一個')
    store.loadFile(other)
    expect(currentFile(store.getState())).toBe(other)
    expect(store.getState().canvasId).toBe(other.canvases[0].id)
    expect(store.getState().selectedId).toBe(other.canvases[0].rootId)
    expect(store.getState().editingId).toBeNull()
    store.undo()
    expect(currentFile(store.getState())).toBe(other)
  })

  it('setTitle 修改標題但不新增復原紀錄，復原後標題保持', () => {
    const { store, a } = setup()
    store.select(a)
    store.addChild()
    store.setTitle('新標題')
    expect(currentFile(store.getState()).title).toBe('新標題')
    store.undo()
    expect(currentFile(store.getState()).title).toBe('新標題')
    expect(store.getState().history.past).toHaveLength(0)
  })

  it('organize 修改所屬資料夾與釘選但不新增復原紀錄，復原、重做後仍保持', () => {
    const { store, a } = setup()
    store.select(a)
    store.addChild()
    store.organize((file) => ({ ...file, folderId: 'f1', pinned: true, organizedAt: 500 }))
    expect(currentFile(store.getState())).toMatchObject({ folderId: 'f1', pinned: true })
    expect(store.getState().history.past).toHaveLength(1)
    store.undo()
    expect(currentFile(store.getState())).toMatchObject({ folderId: 'f1', pinned: true, organizedAt: 500 })
    store.redo()
    expect(currentFile(store.getState())).toMatchObject({ folderId: 'f1', pinned: true })
  })

  it('setLayout 切換版面，可以復原；相同版面不新增紀錄', () => {
    const { store } = setup()
    store.setLayout('mindmap')
    expect(store.getState().history.past).toHaveLength(0)
    store.setLayout('logic')
    expect(file(store).layout).toBe('logic')
    store.undo()
    expect(file(store).layout).toBe('mindmap')
  })

  it('setStyle 套用到選取節點，可以復原；無選取時不動作', () => {
    const { store, a } = setup()
    store.select(null)
    store.setStyle({ color: '#e53e3e' })
    expect(store.getState().history.past).toHaveLength(0)
    store.select(a)
    store.setStyle({ color: '#e53e3e' })
    expect(file(store).nodes[a].style.color).toBe('#e53e3e')
    store.undo()
    expect(file(store).nodes[a].style.color).toBeUndefined()
  })

  it('編輯中 setStyle 仍在編輯中，樣式算一步', () => {
    const { store, a } = setup()
    store.startEditing(a)
    store.setStyle({ fontSize: 24 })
    expect(store.getState().editingId).toBe(a)
    expect(file(store).nodes[a].style.fontSize).toBe(24)
    store.updateContent(a, [{ type: 'text', text: '新內容' }])
    expect(store.getState().editingId).toBeNull()
    store.undo()
    expect(file(store).nodes[a].style.fontSize).toBe(24)
    store.undo()
    expect(file(store).nodes[a].style.fontSize).toBeUndefined()
  })

  it('連線模式：點其他節點建立關聯線並選取它，可以一步復原', () => {
    const { store, a, b } = setup()
    store.select(a)
    store.startConnecting()
    expect(store.getState().connecting).toBe(true)
    store.connectTo(a)
    expect(store.getState().connecting).toBe(true)
    expect(relationsOf(file(store))).toEqual({})
    store.connectTo(b)
    const [relation] = Object.values(relationsOf(file(store)))
    expect(relation).toMatchObject({ sourceId: a, targetId: b })
    expect(store.getState()).toMatchObject({ connecting: false, selectedId: null, selectedRelationId: relation.id })
    store.undo()
    expect(relationsOf(file(store))).toEqual({})
    expect(store.getState().selectedRelationId).toBeNull()
  })

  it('取消連線模式不建立；沒有選取節點時不能進入', () => {
    const { store, a } = setup()
    store.select(null)
    store.startConnecting()
    expect(store.getState().connecting).toBe(false)
    store.select(a)
    store.startConnecting()
    store.cancelConnecting()
    expect(store.getState().connecting).toBe(false)
    expect(store.getState().history.past).toHaveLength(0)
  })

  it('選取關聯線後刪除；選取節點會取消選取線', () => {
    const { store, a, b } = setup()
    store.select(a)
    store.startConnecting()
    store.connectTo(b)
    const id = store.getState().selectedRelationId!
    store.select(b)
    expect(store.getState().selectedRelationId).toBeNull()
    store.selectRelation(id)
    expect(store.getState().selectedId).toBeNull()
    store.deleteSelected()
    expect(relationsOf(file(store))).toEqual({})
    expect(file(store).nodes[a]).toBeDefined()
  })

  it('修改關聯線（把手、標籤）各算一步；內容沒變時不新增紀錄', () => {
    const { store, a, b } = setup()
    store.select(a)
    store.startConnecting()
    store.connectTo(b)
    const id = store.getState().selectedRelationId!
    const steps = store.getState().history.past.length
    store.updateRelation(id, { sourceControl: { x: 10, y: -40 } })
    store.updateRelation(id, { label: '依據' })
    expect(relationsOf(file(store))[id]).toMatchObject({ sourceControl: { x: 10, y: -40 }, label: '依據' })
    expect(store.getState().history.past).toHaveLength(steps + 2)
    store.updateRelation(id, { label: '依據' })
    expect(store.getState().history.past).toHaveLength(steps + 2)
    store.undo()
    expect(relationsOf(file(store))[id].label).toBe('')
    expect(store.getState().selectedRelationId).toBe(id)
  })

  it('previewRelation 不新增紀錄；updateRelation 以預覽前為基準算一步', () => {
    const { store, a, b } = setup()
    store.select(a)
    store.startConnecting()
    store.connectTo(b)
    const id = store.getState().selectedRelationId!
    const steps = store.getState().history.past.length
    store.previewRelation(id, { style: { color: '#ff0000' } })
    expect(relationsOf(file(store))[id].style.color).toBe('#ff0000')
    expect(store.getState().history.past).toHaveLength(steps)
    store.updateRelation(id, { style: { color: '#00ff00' } })
    expect(store.getState().history.past).toHaveLength(steps + 1)
    store.undo()
    expect(relationsOf(file(store))[id].style.color).toBeUndefined()
  })

  it('刪除節點時連到它的關聯線一起刪除，復原時一起恢復', () => {
    const { store, a, b } = setup()
    store.select(a)
    store.startConnecting()
    store.connectTo(b)
    store.select(a)
    store.deleteSelected()
    expect(relationsOf(file(store))).toEqual({})
    store.undo()
    expect(Object.keys(relationsOf(file(store)))).toHaveLength(1)
  })

  it('previewStyle 立即更新畫面但不新增復原紀錄；setStyle 以預覽前為基準算一步', () => {
    const { store, a } = setup()
    store.select(a)
    store.previewStyle({ background: 'rgba(0, 0, 0, 0.5)' })
    store.previewStyle({ background: 'rgba(0, 0, 0, 0.25)' })
    expect(file(store).nodes[a].style.background).toBe('rgba(0, 0, 0, 0.25)')
    expect(store.getState().history.past).toHaveLength(0)
    store.setStyle({ background: 'rgba(0, 0, 0, 0.25)' })
    expect(store.getState().history.past).toHaveLength(1)
    store.undo()
    expect(file(store).nodes[a].style.background).toBeUndefined()
  })

  it('預覽後其他修改成為基準，之後的 setStyle 不會蓋掉它', () => {
    const { store, a, b } = setup()
    store.select(a)
    store.previewStyle({ color: '#e53e3e' })
    store.setCollapsed(a, true)
    store.select(b)
    store.setStyle({ color: '#3182ce' })
    expect(file(store).nodes[a].collapsed).toBe(true)
    expect(file(store).nodes[b].style.color).toBe('#3182ce')
  })

  it('replaceTree 取代整個節點樹，可以一步復原；沒有變化時不新增復原紀錄', () => {
    const store = createEditorStore(createFile('根'))
    const before = file(store)
    const tree = (t: string, children: ClipNode[] = []): ClipNode => ({
      content: [{ type: 'text', text: t }],
      style: {},
      collapsed: false,
      children,
    })
    store.replaceTree(tree('新根', [tree('甲'), tree('乙')]))
    expect(file(store).nodes[before.rootId].children).toHaveLength(2)
    expect(store.getState().selectedId).toBe(before.rootId)
    store.undo()
    const undone = file(store)
    expect(contentOf(undone)).toEqual(contentOf(before))
    store.replaceTree(tree('根'))
    expect(file(store)).toBe(undone)
    expect(store.getState().history.past).toHaveLength(0)
  })

  it('pasteChildren 貼上分支為子節點並選取第一個；可以一步復原', () => {
    const store = createEditorStore(createFile('根'))
    const rootId = file(store).rootId
    const tree = (t: string, children: ClipNode[] = []): ClipNode => ({
      content: [{ type: 'text', text: t }],
      style: {},
      collapsed: false,
      children,
    })
    store.pasteChildren(rootId, [tree('甲', [tree('乙')]), tree('丙')])
    const root = file(store).nodes[rootId]
    expect(root.children).toHaveLength(2)
    expect(store.getState().selectedId).toBe(root.children[0])
    expect(file(store).nodes[root.children[0]].children).toHaveLength(1)
    store.undo()
    expect(file(store).nodes[rootId].children).toHaveLength(0)
    store.pasteChildren(rootId, [])
    expect(store.getState().history.past).toHaveLength(0)
  })

  it('setAllCollapsed 一步復原；沒有變動時不新增紀錄', () => {
    const { store, a } = setup()
    const before = store.getState().history
    store.setAllCollapsed(false)
    expect(store.getState().history).toBe(before)
    store.setAllCollapsed(true)
    expect(file(store).nodes[a].collapsed).toBe(true)
    store.undo()
    expect(file(store).nodes[a].collapsed).toBe(false)
    store.setAllCollapsed(true)
    store.setAllCollapsed(false)
    expect(file(store).nodes[a].collapsed).toBe(false)
  })

  it('setAllCollapsed 後選取的節點被隱藏時改選第一層祖先', () => {
    const { store, a, a1 } = setup()
    store.select(a1)
    store.addChild()
    store.setAllCollapsed(true)
    expect(store.getState().selectedId).toBe(a)
  })

  it('setAllCollapsed 後選取的節點仍可見時不變', () => {
    const { store, b } = setup()
    store.select(b)
    store.setAllCollapsed(true)
    expect(store.getState().selectedId).toBe(b)
  })

  describe('備註樣式', () => {
    it('修改選取節點的備註樣式，算一步；預覽不新增紀錄，之後設定以預覽前為基準', () => {
      const { store, a } = setup()
      store.setNote({ kind: 'node', id: a }, [{ type: 'text', text: '甲' }])
      store.select(a)
      const before = store.getState().history
      store.previewNoteStyle({ background: '#ffffff' })
      expect(file(store).nodes[a].noteStyle).toEqual({ background: '#ffffff' })
      store.setNoteStyle({ background: '#eeeeee' })
      expect(file(store).nodes[a].noteStyle).toEqual({ background: '#eeeeee' })
      store.undo()
      expect(contentOf(store.getState().history.present)).toEqual(contentOf(before.present))
      expect('noteStyle' in file(store).nodes[a]).toBe(false)
    })

    it('選取關聯線時修改線的備註樣式；沒有備註時不動', () => {
      const { store, a, b } = setup()
      store.select(a)
      store.startConnecting()
      store.connectTo(b)
      const relationId = store.getState().selectedRelationId!
      const before = store.getState().history
      store.setNoteStyle({ fontSize: 16 })
      expect(store.getState().history).toBe(before)
      store.setNote({ kind: 'relation', id: relationId }, [{ type: 'text', text: '依據' }])
      store.setNoteStyle({ fontSize: 16 })
      expect(relationsOf(file(store))[relationId].noteStyle).toEqual({ fontSize: 16 })
    })
  })

  describe('備註顯示', () => {
    const settings = { untyped: { expanded: false, style: {} }, types: [], updatedAt: 1 }
    function noted() {
      const ctx = setup()
      const store = createEditorStore(currentFile(ctx.store.getState()), { noteTypes: () => settings })
      for (const id of [ctx.a, ctx.a1, ctx.b]) store.setNote({ kind: 'node', id }, [{ type: 'text', text: id }])
      return { ...ctx, store }
    }

    it('切換選取節點的備註，算一步，選取不變；沒有備註時不動', () => {
      const { store, a, root } = noted()
      store.select(a)
      store.toggleNoteShown()
      expect(file(store).nodes[a].noteDisplay).toBe('shown')
      expect(store.getState().selectedId).toBe(a)
      store.toggleNoteShown()
      expect('noteDisplay' in file(store).nodes[a]).toBe(false)
      store.undo()
      expect(file(store).nodes[a].noteDisplay).toBe('shown')
      store.select(root)
      const before = store.getState().history
      store.toggleNoteShown()
      expect(store.getState().history).toBe(before)
    })

    it('切換選取關聯線的備註，選取的線不變', () => {
      const { store, a, b } = noted()
      store.select(a)
      store.startConnecting()
      store.connectTo(b)
      const relationId = store.getState().selectedRelationId!
      store.setNote({ kind: 'relation', id: relationId }, [{ type: 'text', text: '線' }])
      store.toggleNoteShown()
      expect(relationsOf(file(store))[relationId].noteDisplay).toBe('shown')
      expect(store.getState().selectedRelationId).toBe(relationId)
    })

    it('展開／收合子節點及其備註：一起切換收合與備註，算一步，選取與編輯狀態不變', () => {
      const { store, a, a1, b } = noted()
      store.select(a)
      store.startEditing(a)
      store.toggleSubtree()
      expect(file(store).nodes[a].collapsed).toBeFalsy()
      expect([a, a1].map((id) => file(store).nodes[id].noteDisplay)).toEqual(['shown', 'shown'])
      expect(store.getState().selectedId).toBe(a)
      expect(store.getState().editingId).toBe(a)
      store.toggleSubtree()
      expect(file(store).nodes[a].collapsed).toBe(true)
      expect([a, a1].map((id) => file(store).nodes[id].noteDisplay)).toEqual([undefined, undefined])
      store.undo()
      expect(file(store).nodes[a].collapsed).toBe(false)
      expect([a, a1].map((id) => file(store).nodes[id].noteDisplay)).toEqual(['shown', 'shown'])
      expect(file(store).nodes[b].noteDisplay).toBeUndefined()
    })

    it('展開／收合全部子節點及其備註：展開所有層級，收合只收合選取節點，算一步', () => {
      const { store, a, a1, root } = noted()
      store.select(a)
      store.toggleSubtree()
      store.toggleSubtree()
      store.select(root)
      store.toggleSubtreeAll()
      expect(file(store).nodes[a].collapsed).toBe(false)
      expect(file(store).nodes[a1].noteDisplay).toBe('shown')
      expect(store.getState().selectedId).toBe(root)
      store.select(a)
      store.toggleSubtreeAll()
      expect(file(store).nodes[a].collapsed).toBe(true)
      expect(file(store).nodes[a1].noteDisplay).toBeUndefined()
      store.undo()
      expect(file(store).nodes[a].collapsed).toBe(false)
      expect(file(store).nodes[a1].noteDisplay).toBe('shown')
    })

    it('子節點與全部：一次算一步', () => {
      const { store, a, a1, b } = noted()
      store.select(a)
      store.toggleSubtree()
      expect(file(store).nodes[a].noteDisplay).toBe('shown')
      expect(file(store).nodes[a1].noteDisplay).toBe('shown')
      expect(file(store).nodes[b].noteDisplay).toBeUndefined()
      store.setAllNoteShown(true)
      expect(file(store).nodes[b].noteDisplay).toBe('shown')
      store.undo()
      expect(file(store).nodes[b].noteDisplay).toBeUndefined()
      expect(file(store).nodes[a1].noteDisplay).toBe('shown')
      store.setAllNoteShown(false)
      expect([a, a1, b].map((id) => file(store).nodes[id].noteDisplay)).toEqual([undefined, undefined, undefined])
    })
  })

  describe('setNote', () => {
    it('保存備註算一步，保留選取與編輯狀態；復原後回到原狀', () => {
      const { store, a, b } = setup()
      store.select(b)
      store.startEditing(b)
      store.setNote({ kind: 'node', id: a }, [{ type: 'text', text: '備註' }])
      expect(file(store).nodes[a].note).toEqual([{ type: 'text', text: '備註' }])
      expect(store.getState().selectedId).toBe(b)
      expect(store.getState().editingId).toBe(b)
      store.undo()
      expect(file(store).nodes[a].note).toBeUndefined()
      store.redo()
      expect(file(store).nodes[a].note).toEqual([{ type: 'text', text: '備註' }])
    })

    it('設定備註類型算一步，可以復原；沒有改變時不新增復原紀錄', () => {
      const { store, a } = setup()
      const target = { kind: 'node', id: a } as const
      store.setNote(target, [{ type: 'text', text: '備註' }])
      store.setNoteType(target, 't1')
      expect(file(store).nodes[a].noteType).toBe('t1')
      const before = store.getState().history
      store.setNoteType(target, 't1')
      expect(store.getState().history).toBe(before)
      store.undo()
      expect(file(store).nodes[a].noteType).toBeUndefined()
      expect(file(store).nodes[a].note).toEqual([{ type: 'text', text: '備註' }])
      store.redo()
      expect(file(store).nodes[a].noteType).toBe('t1')
    })

    it('編輯中切換備註展開算一步，仍在編輯中，和結束編輯的內容修改分開復原', () => {
      const { store, a } = setup()
      const target = { kind: 'node', id: a } as const
      store.select(a)
      store.startEditing(a)
      store.setEditingNoteShown(target, true)
      expect(file(store).nodes[a].noteDisplay).toBe('shown')
      expect(store.getState().editingId).toBe(a)
      const before = store.getState().history
      store.setEditingNoteShown(target, true)
      expect(store.getState().history).toBe(before)
      store.updateContentWithNote(a, [{ type: 'text', text: '甲\n> 備註' }])
      expect(file(store).nodes[a].note).toEqual([{ type: 'text', text: '備註' }])
      store.undo()
      expect(file(store).nodes[a].note).toBeUndefined()
      expect(file(store).nodes[a].noteDisplay).toBe('shown')
      store.undo()
      expect(file(store).nodes[a].noteDisplay).toBeUndefined()
    })

    it('內容沒有改變時不新增復原紀錄', () => {
      const { store, a } = setup()
      const before = store.getState().history
      store.setNote({ kind: 'node', id: a }, [])
      expect(store.getState().history).toBe(before)
    })

    it('刪除節點時備註一起刪除，復原時一起恢復', () => {
      const { store, a } = setup()
      store.setNote({ kind: 'node', id: a }, [{ type: 'text', text: '備註' }])
      store.select(a)
      store.deleteSelected()
      expect(file(store).nodes[a]).toBeUndefined()
      store.undo()
      expect(file(store).nodes[a].note).toEqual([{ type: 'text', text: '備註' }])
    })

    it('關聯線備註隨線刪除，復原時恢復', () => {
      const { store, a, b } = setup()
      store.select(a)
      store.startConnecting()
      store.connectTo(b)
      const id = store.getState().selectedRelationId!
      store.setNote({ kind: 'relation', id }, [{ type: 'text', text: '依據' }])
      store.deleteSelected()
      expect(relationsOf(file(store))[id]).toBeUndefined()
      store.undo()
      expect(relationsOf(file(store))[id].note).toEqual([{ type: 'text', text: '依據' }])
    })

    it('指定畫布時保存到該畫布', () => {
      const { store, a } = setup()
      const canvasId = store.getState().canvasId
      store.addCanvas()
      store.setNote({ kind: 'node', id: a }, [{ type: 'text', text: '備註' }], canvasId)
      expect(currentFile(store.getState()).canvases[0].nodes[a].note).toEqual([{ type: 'text', text: '備註' }])
    })
  })

  describe('標籤', () => {
    const tagsOfNode = (store: ReturnType<typeof setup>['store'], id: string) => file(store).nodes[id].tags ?? []

    it('貼上分支依名稱對應標籤：同名沿用目前檔案的顏色，沒有就新增；整個貼上一步復原', () => {
      const { store, a, b } = setup()
      store.addTag(a, '待辦', '#e53e3e')
      const tree: ClipNode = {
        content: [{ type: 'text', text: '貼上' }],
        style: {},
        collapsed: false,
        children: [],
        tags: [{ name: '待辦', color: '#3182ce' }, { name: '新的', color: '#38a169' }],
      }
      store.pasteChildren(b, [tree])
      const pasted = file(store).nodes[b].children.at(-1)!
      const all = currentFile(store.getState()).tags!
      expect(tagsOfNode(store, pasted).map((id) => [all[id].name, all[id].color])).toEqual([
        ['待辦', '#e53e3e'],
        ['新的', '#38a169'],
      ])
      store.undo()
      expect(Object.values(currentFile(store.getState()).tags!).map((t) => t.name)).toEqual(['待辦'])
    })

    it('套用 Markdown 還原標籤，缺少的依 tagColors 新增', () => {
      const base = setup()
      const store = createEditorStore(currentFile(base.store.getState()), { tagColors: () => ['#805ad5'] })
      const root: ClipNode = { content: [{ type: 'text', text: '根' }], style: {}, collapsed: false, children: [], tags: [{ name: '甲' }] }
      expect(store.replaceTree(root)).toBe(true)
      const all = currentFile(store.getState()).tags!
      const id = file(store).nodes[file(store).rootId].tags![0]
      expect(all[id]).toMatchObject({ name: '甲', color: '#805ad5' })
    })

    it('加入、撕下各算一步，可以復原', () => {
      const { store, a } = setup()
      store.addTag(a, '待辦', '#e53e3e')
      const id = tagsOfNode(store, a)[0]
      expect(currentFile(store.getState()).tags?.[id].name).toBe('待辦')
      store.setNodeTag(a, id, false)
      expect(tagsOfNode(store, a)).toEqual([])
      store.undo()
      expect(tagsOfNode(store, a)).toEqual([id])
      store.undo()
      expect(currentFile(store.getState()).tags).toBeUndefined()
    })

    it('改名合併一步完成，復原後恢復兩個標籤', () => {
      const { store, a, b } = setup()
      store.addTag(a, '待辦', '#e53e3e')
      store.addTag(b, 'TODO', '#3182ce')
      const from = tagsOfNode(store, a)[0]
      const to = tagsOfNode(store, b)[0]
      store.renameTag(from, 'todo')
      expect(tagsOfNode(store, a)).toEqual([to])
      expect(Object.keys(currentFile(store.getState()).tags ?? {})).toEqual([to])
      store.undo()
      expect(tagsOfNode(store, a)).toEqual([from])
    })

    it('刪除後節點撕下標籤，復原時一起恢復；保留選取', () => {
      const { store, a } = setup()
      store.addTag(a, '待辦', '#e53e3e')
      const id = tagsOfNode(store, a)[0]
      store.select(a)
      store.recolorTag(id, '#3182ce')
      store.deleteTag(id)
      expect(tagsOfNode(store, a)).toEqual([])
      expect(store.getState().selectedId).toBe(a)
      store.undo()
      expect(tagsOfNode(store, a)).toEqual([id])
      expect(currentFile(store.getState()).tags?.[id].color).toBe('#3182ce')
    })

    it('沒有改變時不新增紀錄', () => {
      const { store, a } = setup()
      store.addTag(a, '待 辦', '#e53e3e')
      expect(store.getState().history.past).toHaveLength(0)
    })
  })

  describe('標籤類型', () => {
    const file = (store: ReturnType<typeof setup>['store']) => currentFile(store.getState())
    const tagsOfNode = (store: ReturnType<typeof setup>['store'], id: string) => currentCanvas(store.getState()).nodes[id].tags ?? []
    const typeIdNamed = (store: ReturnType<typeof setup>['store'], name: string) => Object.values(tagTypesOf(file(store))).find((t) => t.name === name)!.id

    it('新增、改名、改樣式、指定預設、改變標籤的類型、刪除各算一步，可以復原', () => {
      const { store, a } = setup()
      store.addTag(a, '待辦', '#e53e3e')
      const tagId = tagsOfNode(store, a)[0]
      const steps = store.getState().history.past.length
      expect(store.addTagType('狀態')).toBe(true)
      const id = typeIdNamed(store, '狀態')
      expect(store.renameTagType(id, '進度')).toBe(true)
      store.setTagTypeStyle(id, { placement: 'outside-right' })
      store.setDefaultTagType(id)
      store.setTagType(tagId, GENERAL_TAG_TYPE_ID)
      store.setDefaultTagType(GENERAL_TAG_TYPE_ID)
      store.deleteTagType(id)
      expect(store.getState().history.past.length - steps).toBe(7)
      expect(tagTypesOf(file(store))[id]).toBeUndefined()
      store.undo()
      expect(tagTypesOf(file(store))[id]).toMatchObject({ name: '進度', style: { placement: 'outside-right' } })
      store.undo()
      expect(defaultTagTypeId(file(store))).toBe(id)
      store.undo()
      expect(file(store).tags![tagId].typeId).toBeUndefined()
    })

    it('名稱空白或重複時不新增、不改名，也不新增紀錄；預設類型不能刪除', () => {
      const { store } = setup()
      expect(store.addTagType(' ')).toBe(false)
      expect(store.addTagType('一般')).toBe(false)
      store.addTagType('狀態')
      const steps = store.getState().history.past.length
      expect(store.renameTagType(typeIdNamed(store, '狀態'), '一般')).toBe(false)
      store.deleteTagType(GENERAL_TAG_TYPE_ID)
      expect(store.getState().history.past.length).toBe(steps)
    })
  })

  describe('畫布', () => {
    const state = (store: ReturnType<typeof setup>['store']) => store.getState()
    const canvases = (store: ReturnType<typeof setup>['store']) => currentFile(state(store)).canvases

    it('addCanvas 新增並切換到新畫布，選取其根節點；可以復原', () => {
      const { store } = setup()
      const first = state(store).canvasId
      store.addCanvas()
      expect(canvases(store)).toHaveLength(2)
      expect(state(store).canvasId).toBe(canvases(store)[1].id)
      expect(state(store).selectedId).toBe(canvases(store)[1].rootId)
      store.undo()
      expect(canvases(store)).toHaveLength(1)
      expect(state(store).canvasId).toBe(first)
    })

    it('switchCanvas 切換畫布不產生復原紀錄；不存在的畫布不動作', () => {
      const { store } = setup()
      const first = state(store).canvasId
      store.addCanvas()
      const past = state(store).history.past.length
      store.switchCanvas(first)
      expect(state(store).canvasId).toBe(first)
      expect(state(store).selectedId).toBe(file(store).rootId)
      expect(state(store).history.past).toHaveLength(past)
      store.switchCanvas('missing')
      expect(state(store).canvasId).toBe(first)
    })

    it('各畫布的節點操作互不影響', () => {
      const { store } = setup()
      const firstNodes = file(store).nodes
      store.addCanvas()
      store.addChild()
      expect(Object.keys(file(store).nodes)).toHaveLength(2)
      expect(canvases(store)[0].nodes).toBe(firstNodes)
    })

    it('renameCanvas 改名可以復原', () => {
      const { store } = setup()
      const id = state(store).canvasId
      store.renameCanvas(id, '架構')
      expect(canvases(store)[0].title).toBe('架構')
      store.undo()
      expect(canvases(store)[0].title).toBe('畫布 1')
    })

    it('deleteCanvas 刪除目前畫布時切換到相鄰畫布；最後一個不能刪；復原可救回', () => {
      const { store } = setup()
      const first = state(store).canvasId
      store.addCanvas()
      const second = state(store).canvasId
      store.deleteCanvas(second)
      expect(canvases(store).map((c) => c.id)).toEqual([first])
      expect(state(store).canvasId).toBe(first)
      store.deleteCanvas(first)
      expect(canvases(store)).toHaveLength(1)
      store.undo()
      expect(canvases(store).map((c) => c.id)).toEqual([first, second])
      expect(state(store).canvasId).toBe(second)
    })

    it('復原其他畫布的修改時自動切換到該畫布', () => {
      const { store, a } = setup()
      const first = state(store).canvasId
      store.select(a)
      store.addChild()
      store.addCanvas()
      const second = state(store).canvasId
      store.undo()
      expect(state(store).canvasId).toBe(first)
      store.redo()
      expect(state(store).canvasId).toBe(second)
      store.switchCanvas(first)
      store.undo()
      expect(state(store).canvasId).toBe(first)
      expect(canvases(store)).toHaveLength(1)
    })

    it('復原改到多個畫布的一步時，目前畫布也有變動就留在目前畫布', () => {
      const { store, a } = setup()
      const first = state(store).canvasId
      store.addTag(a, '待辦', '#ff0000')
      const [tagId] = Object.keys(currentFile(state(store)).tags!)
      store.addCanvas()
      const second = state(store).canvasId
      const root = canvases(store)[1].rootId
      store.setNodeTag(root, tagId, true)
      store.deleteTag(tagId)
      store.undo()
      expect(state(store).canvasId).toBe(second)
      expect(canvases(store).map((c) => c.nodes[c.id === first ? a : root].tags)).toEqual([[tagId], [tagId]])
      store.redo()
      expect(state(store).canvasId).toBe(second)
    })

    it('預覽樣式還沒選定就復原：預覽不保留', () => {
      const { store, a, b } = setup()
      store.setNote({ kind: 'node', id: b }, [{ type: 'text', text: '備註' }])
      store.select(a)
      store.previewStyle({ background: '#ff0000' })
      store.undo()
      expect(currentCanvas(state(store)).nodes[a].style.background).toBeUndefined()
      store.redo()
      expect(currentCanvas(state(store)).nodes[a].style.background).toBeUndefined()
    })

    it('applyRemote 保留仍存在的畫布，不存在時顯示第一個', () => {
      const { store } = setup()
      store.addCanvas()
      const remote = currentFile(state(store))
      store.applyRemote(remote)
      expect(state(store).canvasId).toBe(remote.canvases[1].id)
      store.applyRemote({ ...remote, canvases: [remote.canvases[0]] })
      expect(state(store).canvasId).toBe(remote.canvases[0].id)
    })
  })

  describe('goTo', () => {
    it('跳到其他畫布的節點：切換畫布、展開上層、選取並要求置中；展開可以復原', () => {
      const { store, a, a1 } = setup()
      const first = store.getState().canvasId
      store.setCollapsed(a, true)
      store.addCanvas()
      expect(store.goTo({ canvasId: first, nodeId: a1 })).toBe('ok')
      expect(store.getState()).toMatchObject({ canvasId: first, selectedId: a1, focusId: a1, editingId: null })
      expect(file(store).nodes[a].collapsed).toBe(false)
      store.clearFocus()
      expect(store.getState().focusId).toBeNull()
      store.undo()
      expect(file(store).nodes[a].collapsed).toBe(true)
    })

    it('只指定畫布時選取根節點；上層沒有收合時不新增復原紀錄', () => {
      const { store, root } = setup()
      const first = store.getState().canvasId
      store.addCanvas()
      const past = store.getState().history.past.length
      expect(store.goTo({ canvasId: first })).toBe('ok')
      expect(store.getState()).toMatchObject({ canvasId: first, selectedId: root, focusId: root })
      expect(store.getState().history.past).toHaveLength(past)
    })

    it('目標畫布已刪除時不動作；節點已刪除時切到該畫布並選取根節點', () => {
      const { store, root } = setup()
      const first = store.getState().canvasId
      expect(store.goTo({ canvasId: 'missing' })).toBe('missing-canvas')
      expect(store.getState().canvasId).toBe(first)
      store.addCanvas()
      expect(store.goTo({ canvasId: first, nodeId: 'missing' })).toBe('missing-node')
      expect(store.getState()).toMatchObject({ canvasId: first, selectedId: root })
    })
  })
})

describe('reveal', () => {
  it('節點被收合隱藏時展開上層、選取並要求置中；展開可以復原', () => {
    const { store, a, a1 } = setup()
    store.setCollapsed(a, true)
    store.reveal({ kind: 'node', id: a1 })
    expect(store.getState()).toMatchObject({ selectedId: a1, selectedRelationId: null, focusId: a1 })
    expect(file(store).nodes[a].collapsed).toBe(false)
    store.undo()
    expect(file(store).nodes[a].collapsed).toBe(true)
  })

  it('節點可見時不新增復原紀錄', () => {
    const { store, b } = setup()
    const past = store.getState().history.past.length
    store.reveal({ kind: 'node', id: b })
    expect(store.getState()).toMatchObject({ selectedId: b, focusId: b })
    expect(store.getState().history.past).toHaveLength(past)
  })

  it('關聯線：展開兩端的上層並選取線', () => {
    const { store, a, a1, b } = setup()
    store.select(a1)
    store.startConnecting()
    store.connectTo(b)
    const relationId = store.getState().selectedRelationId!
    store.setCollapsed(a, true)
    store.reveal({ kind: 'relation', id: relationId })
    expect(store.getState()).toMatchObject({ selectedId: null, selectedRelationId: relationId, focusId: relationId })
    expect(file(store).nodes[a].collapsed).toBe(false)
  })

  it('目標不存在時不動作', () => {
    const { store } = setup()
    const before = store.getState()
    store.reveal({ kind: 'node', id: 'missing' })
    store.reveal({ kind: 'relation', id: 'missing' })
    expect(store.getState()).toBe(before)
  })
})

describe('expandTo', () => {
  it('展開上層算一步，選取與編輯狀態不變；已經看得到時不新增紀錄', () => {
    const { store, a, a1, b } = setup()
    store.setCollapsed(a, true)
    store.startEditing(b)
    const past = store.getState().history.past.length
    store.expandTo({ kind: 'node', id: a1 })
    expect(file(store).nodes[a].collapsed).toBe(false)
    expect(store.getState()).toMatchObject({ selectedId: b, editingId: b })
    expect(store.getState().history.past).toHaveLength(past + 1)
    store.expandTo({ kind: 'node', id: a1 })
    expect(store.getState().history.past).toHaveLength(past + 1)
  })
})

describe('節點上限（#150）', () => {
  const tree = (children: ClipNode[] = []): ClipNode => ({
    content: [{ type: 'text', text: '節點' }],
    style: {},
    collapsed: false,
    children,
  })

  /** 根節點下掛 count - 1 個子節點，共 count 個節點 */
  function sized(count: number) {
    const onNodeLimit = vi.fn()
    const store = createEditorStore(createFile('根'), { onNodeLimit })
    const rootId = file(store).rootId
    store.pasteChildren(rootId, Array.from({ length: count - 1 }, () => tree()))
    store.select(file(store).nodes[rootId].children[0])
    return { store, rootId, onNodeLimit, size: () => Object.keys(file(store).nodes).length }
  }

  it('1498 個節點時還能新增子節點與同層節點各一次，到 1500 後擋下並通知', () => {
    const { store, onNodeLimit, size } = sized(1498)
    store.addChild()
    store.addSibling()
    expect(size()).toBe(1500)
    expect(onNodeLimit).not.toHaveBeenCalled()
    store.addChild()
    store.addSibling()
    expect(size()).toBe(1500)
    expect(onNodeLimit).toHaveBeenCalledTimes(2)
  })

  it('貼上後超過 1500 個節點：不貼上並通知', () => {
    const { store, rootId, onNodeLimit, size } = sized(1400)
    const past = store.getState().history.past.length
    store.pasteChildren(rootId, [tree(Array.from({ length: 100 }, () => tree()))])
    expect(size()).toBe(1400)
    expect(store.getState().history.past).toHaveLength(past)
    expect(onNodeLimit).toHaveBeenCalledTimes(1)
    store.pasteChildren(rootId, [tree(Array.from({ length: 99 }, () => tree()))])
    expect(size()).toBe(1500)
  })

  it('套用 Markdown 的節點樹超過 1500 個節點：不套用、回傳 false 並通知', () => {
    const { store, onNodeLimit, size } = sized(10)
    expect(store.replaceTree(tree(Array.from({ length: 1500 }, () => tree())))).toBe(false)
    expect(size()).toBe(10)
    expect(onNodeLimit).toHaveBeenCalledTimes(1)
    expect(store.replaceTree(tree(Array.from({ length: 1499 }, () => tree())))).toBe(true)
    expect(size()).toBe(1500)
  })
})

describe('搬到…', () => {
  it('選擇目標後成為目標的最後一個子節點，一步復原', () => {
    const { store, root, a, b, a1 } = setup()
    store.select(b)
    store.startMoving()
    expect(store.getState().moving).toBe(true)
    expect(store.moveTo(a)).toBe(true)
    expect(file(store).nodes[a].children).toEqual([a1, b])
    expect(store.getState().moving).toBe(false)
    expect(store.getState().selectedId).toBe(b)
    store.undo()
    expect(file(store).nodes[root].children).toEqual([a, b])
  })

  it('目標是自己或自己的分支時不移動，仍在選擇目標', () => {
    const { store, a, a1 } = setup()
    store.select(a)
    store.startMoving()
    const before = file(store)
    expect(store.moveTo(a1)).toBe(false)
    expect(store.moveTo(a)).toBe(false)
    expect(file(store)).toBe(before)
    expect(store.getState().moving).toBe(true)
  })

  it('根節點不能進入；取消後離開', () => {
    const { store, root, a, b } = setup()
    store.select(root)
    store.startMoving()
    expect(store.getState().moving).toBe(false)
    store.select(a)
    store.startMoving()
    store.setMoveTarget(b)
    expect(store.getState().moveTargetId).toBe(b)
    store.cancelMoving()
    expect(store.getState()).toMatchObject({ moving: false, moveTargetId: null })
  })

  it('目標收合時展開', () => {
    const { store, a, b, a1 } = setup()
    store.setCollapsed(a, true)
    store.select(b)
    store.startMoving()
    store.moveTo(a)
    expect(file(store).nodes[a].collapsed).toBeFalsy()
    expect(file(store).nodes[a].children).toEqual([a1, b])
  })
})

describe('統一寬度', () => {
  it('點選其他節點後完成：全部設定寬度，一步復原', () => {
    const { store, a, b, a1 } = setup()
    store.select(a)
    store.startUnifyWidth()
    expect(store.getState().widthPicks).toEqual([])
    store.toggleWidthPick(a)
    store.toggleWidthPick(b)
    store.toggleWidthPick(a1)
    store.toggleWidthPick(a1)
    expect(store.getState().widthPicks).toEqual([b])
    store.finishUnifyWidth(200)
    expect([file(store).nodes[a].width, file(store).nodes[b].width, file(store).nodes[a1].width]).toEqual([200, 200, undefined])
    expect(store.getState().widthPicks).toBeNull()
    store.undo()
    expect(file(store).nodes[a].width).toBeUndefined()
  })

  it('沒有點選其他節點時完成沒有作用；取消離開且寬度不變', () => {
    const { store, a } = setup()
    store.select(a)
    store.startUnifyWidth()
    const before = file(store)
    store.finishUnifyWidth(200)
    expect(file(store)).toBe(before)
    expect(store.getState().widthPicks).toEqual([])
    store.cancelUnifyWidth()
    expect(store.getState().widthPicks).toBeNull()
  })

  it('沒有選取時不能進入；改選其他節點或進入編輯時離開', () => {
    const { store, a, b } = setup()
    store.select(null)
    store.startUnifyWidth()
    expect(store.getState().widthPicks).toBeNull()
    store.select(a)
    store.startUnifyWidth()
    store.select(b)
    expect(store.getState().widthPicks).toBeNull()
    store.startUnifyWidth()
    store.startEditing(b)
    expect(store.getState().widthPicks).toBeNull()
  })

  it('恢復自動寬度清除選取節點的寬度，算一步', () => {
    const { store, a, b } = setup()
    store.select(a)
    store.startUnifyWidth()
    store.toggleWidthPick(b)
    store.finishUnifyWidth(150)
    store.resetWidth()
    expect(file(store).nodes[a].width).toBeUndefined()
    expect(file(store).nodes[b].width).toBe(150)
    store.undo()
    expect(file(store).nodes[a].width).toBe(150)
  })
})
