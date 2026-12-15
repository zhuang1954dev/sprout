import { describe, expect, it } from 'vitest'
import type { Canvas } from './model'
import { setNote, setNoteType } from './note'
import {
  canSetNoteShown,
  canToggleSubtree,
  canvasTargets,
  isNoteShown,
  isSubtreeAllExpandNext,
  isSubtreeExpandNext,
  parseNoteDisplay,
  setNoteShown,
  subtreeTargets,
  toggleSubtree,
  toggleSubtreeAll,
} from './noteDisplay'
import type { NoteTypeSettings } from './noteTypes'
import { addChild, createFile, setCollapsed } from './operations'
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
  describe('展開／收合子節點及其備註', () => {
    /** 在 setup 的甲一下再加一個子節點，並收合甲一 */
    function withGrandchild() {
      const base = setup()
      const r = addChild(base.canvas, base.a1)
      return { ...base, canvas: setCollapsed(r.canvas, base.a1, true, 1) }
    }

    it('有收起的備註時展開：節點展開一層、它與子節點的備註全部展開，孫節點收合不變', () => {
      const { canvas, a, a1, relation } = withGrandchild()
      expect(isSubtreeExpandNext(canvas, a, settings)).toBe(true)
      const next = toggleSubtree(canvas, a, settings, 5)
      expect(next.nodes[a].collapsed).toBe(false)
      expect(isNoteShown(next.nodes[a], settings)).toBe(true)
      expect(isNoteShown(next.nodes[a1], settings)).toBe(true)
      expect(next.nodes[a1].collapsed).toBe(true)
      expect(relationsOf(next)[relation].noteDisplay).toBeUndefined()
    })

    it('節點被收合、備註都已展開時也是展開', () => {
      const { canvas, a } = setup()
      const shown = setNoteShown(canvas, subtreeTargets(canvas, a), true, settings, 2)
      const collapsed = setCollapsed(shown, a, true, 3)
      expect(isSubtreeExpandNext(collapsed, a, settings)).toBe(true)
      expect(toggleSubtree(collapsed, a, settings, 5).nodes[a].collapsed).toBe(false)
    })

    it('全部已展開時收合：節點收合、它與子節點的備註全部收起', () => {
      const { canvas, a, a1 } = setup()
      const expanded = toggleSubtree(canvas, a, settings, 5)
      expect(isSubtreeExpandNext(expanded, a, settings)).toBe(false)
      const next = toggleSubtree(expanded, a, settings, 6)
      expect(next.nodes[a].collapsed).toBe(true)
      expect(isNoteShown(next.nodes[a], settings)).toBe(false)
      expect(isNoteShown(next.nodes[a1], settings)).toBe(false)
    })

    it('根節點不收合，只切換備註', () => {
      const { canvas, root, a1 } = setup()
      const expanded = toggleSubtree(canvas, root, settings, 5)
      const next = toggleSubtree(expanded, root, settings, 6)
      expect(next.nodes[root].collapsed).toBeFalsy()
      expect(isNoteShown(next.nodes[a1], settings)).toBe(false)
    })

    it('沒有子節點也沒有備註時不能作用', () => {
      const { canvas, a, b, root } = setup()
      expect(canToggleSubtree(canvas, b)).toBe(false)
      expect(canToggleSubtree(canvas, a)).toBe(true)
      expect(canToggleSubtree(canvas, root)).toBe(true)
      expect(toggleSubtree(canvas, b, settings, 5)).toBe(canvas)
      expect(canToggleSubtree(canvas, 'missing')).toBe(false)
    })
  })
  describe('展開／收合全部子節點及其備註', () => {
    /** 在 setup 的甲一下再加一個子節點，並收合甲一 */
    function withGrandchild() {
      const base = setup()
      const r = addChild(base.canvas, base.a1)
      return { ...base, canvas: setCollapsed(r.canvas, base.a1, true, 1), a2: r.nodeId! }
    }

    it('子樹有收合的節點時展開：所有層級取消收合，它與子節點的備註全部展開', () => {
      const { canvas, a, a1, relation } = withGrandchild()
      const shown = setNoteShown(canvas, subtreeTargets(canvas, a), true, settings, 2)
      expect(isSubtreeAllExpandNext(shown, a, settings)).toBe(true)
      expect(isSubtreeExpandNext(shown, a, settings)).toBe(false)
      const next = toggleSubtreeAll(shown, a, settings, 5)
      expect(next.nodes[a1].collapsed).toBe(false)
      expect(isNoteShown(next.nodes[a1], settings)).toBe(true)
      expect(relationsOf(next)[relation].noteDisplay).toBeUndefined()
    })

    it('全部已展開時收合：只收合選取節點，子孫收合狀態不變，備註全部收起', () => {
      const { canvas, a, a1 } = withGrandchild()
      const expanded = toggleSubtreeAll(canvas, a, settings, 5)
      expect(isSubtreeAllExpandNext(expanded, a, settings)).toBe(false)
      const next = toggleSubtreeAll(expanded, a, settings, 6)
      expect(next.nodes[a].collapsed).toBe(true)
      expect(next.nodes[a1].collapsed).toBe(false)
      expect(isNoteShown(next.nodes[a], settings)).toBe(false)
      expect(isNoteShown(next.nodes[a1], settings)).toBe(false)
      expect(isSubtreeAllExpandNext(next, a, settings)).toBe(true)
    })

    it('根節點不收合，只切換備註；沒有子節點也沒有備註時不改變', () => {
      const { canvas, root, a1, b } = withGrandchild()
      const expanded = toggleSubtreeAll(canvas, root, settings, 5)
      const next = toggleSubtreeAll(expanded, root, settings, 6)
      expect(next.nodes[root].collapsed).toBeFalsy()
      expect(isNoteShown(next.nodes[a1], settings)).toBe(false)
      expect(toggleSubtreeAll(canvas, b, settings, 5)).toBe(canvas)
      expect(toggleSubtreeAll(canvas, 'missing', settings, 5)).toBe(canvas)
    })
  })
})
