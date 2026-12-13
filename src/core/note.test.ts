import { describe, expect, it } from 'vitest'
import { addChild, createFile, deleteNode } from './operations'
import { addRelation, deleteRelation, relationsOf, sanitizeRelation } from './relations'
import { noteOf, noteTypeIdOf, resolveNoteStyle, setNote, setNoteStyle, setNoteType } from './note'
import { DEFAULT_NOTE_TYPE_SETTINGS, setNoteTypeStyle } from './noteTypes'

function setup() {
  const base = createFile('主題').canvases[0]
  const r = addChild(base, base.rootId)
  const link = addRelation(r.canvas, base.rootId, r.nodeId!)
  return { canvas: link.canvas, nodeId: r.nodeId!, relationId: link.relationId! }
}

describe('setNote', () => {
  it('保存節點備註並更新節點的修改時間', () => {
    const { canvas, nodeId } = setup()
    const next = setNote(canvas, { kind: 'node', id: nodeId }, [{ type: 'text', text: '訪談 3 位' }], 500)
    expect(next.nodes[nodeId].note).toEqual([{ type: 'text', text: '訪談 3 位' }])
    expect(next.nodes[nodeId].updatedAt).toBe(500)
  })

  it('保存關聯線備註', () => {
    const { canvas, relationId } = setup()
    const next = setNote(canvas, { kind: 'relation', id: relationId }, [{ type: 'formula', latex: 'x' }], 500)
    expect(noteOf(next, { kind: 'relation', id: relationId })).toEqual([{ type: 'formula', latex: 'x' }])
    expect(relationsOf(next)[relationId].updatedAt).toBe(500)
  })

  it('內容沒有改變時回傳原畫布（合併相鄰文字後相同也算沒變）', () => {
    const { canvas, nodeId } = setup()
    const target = { kind: 'node', id: nodeId } as const
    const saved = setNote(canvas, target, [{ type: 'text', text: 'ab' }])
    expect(setNote(saved, target, [{ type: 'text', text: 'a' }, { type: 'text', text: 'b' }])).toBe(saved)
    expect(setNote(canvas, target, [])).toBe(canvas)
    expect(setNote(canvas, { kind: 'relation', id: 'missing' }, [{ type: 'text', text: 'a' }])).toBe(canvas)
  })

  it('清空內容即刪除備註欄位', () => {
    const { canvas, nodeId, relationId } = setup()
    const node = { kind: 'node', id: nodeId } as const
    const relation = { kind: 'relation', id: relationId } as const
    let next = setNote(setNote(canvas, node, [{ type: 'text', text: 'a' }]), relation, [{ type: 'text', text: 'b' }])
    next = setNote(setNote(next, node, [{ type: 'text', text: '' }]), relation, [])
    expect('note' in next.nodes[nodeId]).toBe(false)
    expect('note' in relationsOf(next)[relationId]).toBe(false)
  })

  it('設定節點與關聯線的備註類型，沒有改變時回傳原畫布', () => {
    const { canvas, nodeId, relationId } = setup()
    const node = { kind: 'node', id: nodeId } as const
    const relation = { kind: 'relation', id: relationId } as const
    const typed = setNoteType(setNoteType(canvas, node, 't1', 500), relation, 't2', 500)
    expect(noteTypeIdOf(typed, node)).toBe('t1')
    expect(typed.nodes[nodeId].updatedAt).toBe(500)
    expect(noteTypeIdOf(typed, relation)).toBe('t2')
    expect(setNoteType(typed, node, 't1')).toBe(typed)
    expect(setNoteType(typed, relation, 't2')).toBe(typed)
    expect(setNoteType(typed, { kind: 'node', id: 'missing' }, 't1')).toBe(typed)
    const untyped = setNoteType(setNoteType(typed, node, undefined), relation, undefined)
    expect('noteType' in untyped.nodes[nodeId]).toBe(false)
    expect('noteType' in relationsOf(untyped)[relationId]).toBe(false)
  })

  it('清空備註時類型一起移除', () => {
    const { canvas, nodeId, relationId } = setup()
    const node = { kind: 'node', id: nodeId } as const
    const relation = { kind: 'relation', id: relationId } as const
    let next = setNote(setNote(canvas, node, [{ type: 'text', text: 'a' }]), relation, [{ type: 'text', text: 'b' }])
    next = setNoteType(setNoteType(next, node, 't1'), relation, 't1')
    next = setNote(setNote(next, node, []), relation, [])
    expect(noteTypeIdOf(next, node)).toBeUndefined()
    expect(noteTypeIdOf(next, relation)).toBeUndefined()
  })

  it('備註隨節點或關聯線一起刪除', () => {
    const { canvas, nodeId, relationId } = setup()
    const next = setNote(setNote(canvas, { kind: 'node', id: nodeId }, [{ type: 'text', text: 'a' }]), { kind: 'relation', id: relationId }, [{ type: 'text', text: 'b' }])
    expect(noteOf(deleteRelation(next, relationId), { kind: 'relation', id: relationId })).toBeUndefined()
    const removed = deleteNode(next, nodeId)
    expect(removed.nodes[nodeId]).toBeUndefined()
    expect(relationsOf(removed)[relationId]).toBeUndefined()
  })

  it('整理關聯線時保留備註', () => {
    const { canvas, relationId } = setup()
    const next = setNote(canvas, { kind: 'relation', id: relationId }, [{ type: 'text', text: 'b' }])
    expect(sanitizeRelation(relationsOf(next)[relationId]).note).toEqual([{ type: 'text', text: 'b' }])
  })
})

describe('備註樣式', () => {
  it('修改節點與關聯線的備註樣式，undefined 的項目回到類型樣式，全部回到時移除欄位', () => {
    const { canvas, nodeId, relationId } = setup()
    const node = { kind: 'node', id: nodeId } as const
    const relation = { kind: 'relation', id: relationId } as const
    let next = setNote(setNote(canvas, node, [{ type: 'text', text: '甲' }], 1), relation, [{ type: 'text', text: '乙' }], 1)
    next = setNoteStyle(next, node, { borderColor: '#3182ce' }, 2)
    expect(next.nodes[nodeId].noteStyle).toEqual({ borderColor: '#3182ce' })
    expect(next.nodes[nodeId].updatedAt).toBe(2)
    expect(setNoteStyle(next, node, { borderColor: '#3182ce' }, 3)).toBe(next)
    next = setNoteStyle(next, node, { borderColor: undefined }, 3)
    expect('noteStyle' in next.nodes[nodeId]).toBe(false)
    next = setNoteStyle(next, relation, { fontSize: 16 }, 4)
    expect(relationsOf(next)[relationId].noteStyle).toEqual({ fontSize: 16 })
    expect(sanitizeRelation(relationsOf(next)[relationId]).noteStyle).toEqual({ fontSize: 16 })
  })

  it('沒有備註時不能設定樣式；清空備註時一併移除樣式', () => {
    const { canvas, nodeId } = setup()
    const node = { kind: 'node', id: nodeId } as const
    expect(setNoteStyle(canvas, node, { fontSize: 16 })).toBe(canvas)
    const styled = setNoteStyle(setNote(canvas, node, [{ type: 'text', text: '甲' }]), node, { fontSize: 16 })
    expect('noteStyle' in setNote(styled, node, []).nodes[nodeId]).toBe(false)
  })

  it('實際樣式為類型樣式加上備註樣式，備註的優先', () => {
    const settings = setNoteTypeStyle(DEFAULT_NOTE_TYPE_SETTINGS, null, { borderColor: '#e53e3e', fontSize: 14 }, 1)
    expect(resolveNoteStyle({}, settings)).toEqual({ borderColor: '#e53e3e', fontSize: 14 })
    expect(resolveNoteStyle({ noteStyle: { borderColor: '#3182ce' } }, settings)).toEqual({ borderColor: '#3182ce', fontSize: 14 })
  })
})
