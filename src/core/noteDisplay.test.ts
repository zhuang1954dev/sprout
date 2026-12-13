import { describe, expect, it } from 'vitest'
import type { Canvas } from './model'
import { setNote, setNoteType } from './note'
import { canSetNoteShown, canvasTargets, isNoteShown, parseNoteDisplay, setNoteShown, subtreeTargets } from './noteDisplay'
import type { NoteTypeSettings } from './noteTypes'
import { addChild, createFile } from './operations'
import { addRelation, relationsOf } from './relations'

/** 說明（t1）預設展開，無類型預設收起 */
const settings: NoteTypeSettings = { untyped: { expanded: false, style: {} }, types: [{ id: 't1', name: '說明', expanded: true, style: {} }], updatedAt: 1 }
const text = (t: string) => [{ type: 'text' as const, text: t }]

/** 根(甲(甲一), 乙)；甲有說明備註、甲一有無類型備註、乙沒有備註；甲→乙 的線有無類型備註 */
function setup() {
  let canvas: Canvas = createFile('根').canvases[0]
  const root = canvas.rootId
  let r = addChild(canvas, root)
  canvas = r.canvas
  const a = r.nodeId!
  r = addChild(canvas, a)
  canvas = r.canvas
  const a1 = r.nodeId!
  r = addChild(canvas, root)
  canvas = r.canvas
  const b = r.nodeId!
  canvas = setNoteType(setNote(canvas, { kind: 'node', id: a }, text('甲'), 1), { kind: 'node', id: a }, 't1', 1)
  canvas = setNote(canvas, { kind: 'node', id: a1 }, text('甲一'), 1)
  const link = addRelation(canvas, a, b, 1)
  const relation = link.relationId!
  canvas = setNote(link.canvas, { kind: 'relation', id: relation }, text('線'), 1)
  return { canvas, root, a, a1, b, relation }
}

describe('noteDisplay', () => {
  it('沒有手動設定時依類型預設；沒有備註時不展開', () => {
    const { canvas, a, a1, b } = setup()
    expect(isNoteShown(canvas.nodes[a], settings)).toBe(true)
    expect(isNoteShown(canvas.nodes[a1], settings)).toBe(false)
    expect(isNoteShown({ ...canvas.nodes[b], noteDisplay: 'shown' }, settings)).toBe(false)
  })

  it('類型已被刪除時依無類型預設', () => {
    const { canvas, a } = setup()
    expect(isNoteShown(canvas.nodes[a], { ...settings, types: [] })).toBe(false)
  })

  it('手動設定優先於類型預設；和類型預設相同時記成依類型預設', () => {
    const { canvas, a } = setup()
    const target = [{ kind: 'node' as const, id: a }]
    const hidden = setNoteShown(canvas, target, false, settings, 5)
    expect(hidden.nodes[a].noteDisplay).toBe('hidden')
    expect(hidden.nodes[a].updatedAt).toBe(5)
    expect(isNoteShown(hidden.nodes[a], settings)).toBe(false)
    const back = setNoteShown(hidden, target, true, settings, 6)
    expect('noteDisplay' in back.nodes[a]).toBe(false)
    expect(isNoteShown(back.nodes[a], settings)).toBe(true)
    expect(setNoteShown(back, target, true, settings, 7)).toBe(back)
  })

  it('所有子節點含選取的節點，不含其他分支與關聯線', () => {
    const { canvas, a, a1 } = setup()
    expect(subtreeTargets(canvas, a)).toEqual([
      { kind: 'node', id: a },
      { kind: 'node', id: a1 },
    ])
    expect(subtreeTargets(canvas, 'missing')).toEqual([])
  })

  it('全部展開：所有節點與關聯線的備註都展開，沒有備註的略過', () => {
    const { canvas, a, a1, b, relation } = setup()
    const all = canvasTargets(canvas)
    const next = setNoteShown(canvas, all, true, settings, 5)
    expect(isNoteShown(next.nodes[a], settings)).toBe(true)
    expect(next.nodes[a1].noteDisplay).toBe('shown')
    expect(relationsOf(next)[relation].noteDisplay).toBe('shown')
    expect(next.nodes[b]).toBe(canvas.nodes[b])
    expect(canSetNoteShown(next, all, true, settings)).toBe(false)
    expect(canSetNoteShown(next, all, false, settings)).toBe(true)
  })

  it('沒有可作用的備註時不能操作', () => {
    const { canvas, b } = setup()
    const target = [{ kind: 'node' as const, id: b }]
    expect(canSetNoteShown(canvas, target, true, settings)).toBe(false)
    expect(canSetNoteShown(canvas, target, false, settings)).toBe(false)
    expect(setNoteShown(canvas, target, true, settings)).toBe(canvas)
  })

  it('清空備註時展開狀態一併移除', () => {
    const { canvas, a1 } = setup()
    const shown = setNoteShown(canvas, [{ kind: 'node', id: a1 }], true, settings)
    expect('noteDisplay' in setNote(shown, { kind: 'node', id: a1 }, []).nodes[a1]).toBe(false)
  })

  it('外部資料中的展開狀態只保留合法值', () => {
    expect(parseNoteDisplay('shown')).toBe('shown')
    expect(parseNoteDisplay('hidden')).toBe('hidden')
    expect(parseNoteDisplay('open')).toBeUndefined()
    expect(parseNoteDisplay(undefined)).toBeUndefined()
  })
})
