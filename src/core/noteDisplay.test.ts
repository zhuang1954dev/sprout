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
  setEditingNoteShown,
  setNoteShown,
  subtreeTargets,
  toggleSubtree,
  toggleSubtreeAll,
} from './noteDisplay'
import { addChild, createFile, setCollapsed } from './operations'
import { addRelation, relationsOf } from './relations'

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
  it('沒有記錄時收起，不論類型；沒有備註時不展開', () => {
    const { canvas, a, a1, b } = setup()
    expect(isNoteShown(canvas.nodes[a])).toBe(false)
    expect(isNoteShown(canvas.nodes[a1])).toBe(false)
    expect(isNoteShown({ ...canvas.nodes[b], noteDisplay: 'shown' })).toBe(false)
  })

  it('展開時記錄 shown，收起時移除記錄', () => {
    const { canvas, a } = setup()
    const target = [{ kind: 'node' as const, id: a }]
    const shown = setNoteShown(canvas, target, true, 5)
    expect(shown.nodes[a].noteDisplay).toBe('shown')
    expect(shown.nodes[a].updatedAt).toBe(5)
    expect(isNoteShown(shown.nodes[a])).toBe(true)
    expect(setNoteShown(shown, target, true, 6)).toBe(shown)
    const hidden = setNoteShown(shown, target, false, 7)
    expect('noteDisplay' in hidden.nodes[a]).toBe(false)
    expect(isNoteShown(hidden.nodes[a])).toBe(false)
    expect(setNoteShown(hidden, target, false, 8)).toBe(hidden)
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
    const next = setNoteShown(canvas, all, true, 5)
    expect(isNoteShown(next.nodes[a])).toBe(true)
    expect(next.nodes[a1].noteDisplay).toBe('shown')
    expect(relationsOf(next)[relation].noteDisplay).toBe('shown')
    expect(next.nodes[b]).toBe(canvas.nodes[b])
    expect(canSetNoteShown(next, all, true)).toBe(false)
    expect(canSetNoteShown(next, all, false)).toBe(true)
  })

  it('沒有可作用的備註時不能操作', () => {
    const { canvas, b } = setup()
    const target = [{ kind: 'node' as const, id: b }]
    expect(canSetNoteShown(canvas, target, true)).toBe(false)
    expect(canSetNoteShown(canvas, target, false)).toBe(false)
    expect(setNoteShown(canvas, target, true)).toBe(canvas)
  })

  it('清空備註時展開狀態一併移除', () => {
    const { canvas, a1 } = setup()
    const shown = setNoteShown(canvas, [{ kind: 'node', id: a1 }], true)
    expect('noteDisplay' in setNote(shown, { kind: 'node', id: a1 }, []).nodes[a1]).toBe(false)
  })

  it('編輯中設定展開：還沒有備註也記錄，收起時移除記錄；關聯線同樣適用', () => {
    const { canvas, b, relation } = setup()
    const node = { kind: 'node' as const, id: b }
    const shown = setEditingNoteShown(canvas, node, true, 5)
    expect(shown.nodes[b].noteDisplay).toBe('shown')
    expect(shown.nodes[b].updatedAt).toBe(5)
    expect(setEditingNoteShown(shown, node, true, 6)).toBe(shown)
    expect('noteDisplay' in setEditingNoteShown(shown, node, false, 7).nodes[b]).toBe(false)
    const line = setEditingNoteShown(canvas, { kind: 'relation', id: relation }, true, 5)
    expect(relationsOf(line)[relation].noteDisplay).toBe('shown')
    expect(setEditingNoteShown(canvas, { kind: 'node', id: 'missing' }, true)).toBe(canvas)
  })

  it('外部資料中的展開狀態只保留 shown，其他都視為收起', () => {
    expect(parseNoteDisplay('shown')).toBe('shown')
    expect(parseNoteDisplay('hidden')).toBeUndefined()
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
      expect(isSubtreeExpandNext(canvas, a)).toBe(true)
      const next = toggleSubtree(canvas, a, 5)
      expect(next.nodes[a].collapsed).toBe(false)
      expect(isNoteShown(next.nodes[a])).toBe(true)
      expect(isNoteShown(next.nodes[a1])).toBe(true)
      expect(next.nodes[a1].collapsed).toBe(true)
      expect(relationsOf(next)[relation].noteDisplay).toBeUndefined()
    })

    it('節點被收合、備註都已展開時也是展開', () => {
      const { canvas, a } = setup()
      const shown = setNoteShown(canvas, subtreeTargets(canvas, a), true, 2)
      const collapsed = setCollapsed(shown, a, true, 3)
      expect(isSubtreeExpandNext(collapsed, a)).toBe(true)
      expect(toggleSubtree(collapsed, a, 5).nodes[a].collapsed).toBe(false)
    })

    it('全部已展開時收合：節點收合、它與子節點的備註全部收起', () => {
      const { canvas, a, a1 } = setup()
      const expanded = toggleSubtree(canvas, a, 5)
      expect(isSubtreeExpandNext(expanded, a)).toBe(false)
      const next = toggleSubtree(expanded, a, 6)
      expect(next.nodes[a].collapsed).toBe(true)
      expect(isNoteShown(next.nodes[a])).toBe(false)
      expect(isNoteShown(next.nodes[a1])).toBe(false)
    })

    it('根節點不收合，只切換備註', () => {
      const { canvas, root, a1 } = setup()
      const expanded = toggleSubtree(canvas, root, 5)
      const next = toggleSubtree(expanded, root, 6)
      expect(next.nodes[root].collapsed).toBeFalsy()
      expect(isNoteShown(next.nodes[a1])).toBe(false)
    })

    it('沒有子節點也沒有備註時不能作用', () => {
      const { canvas, a, b, root } = setup()
      expect(canToggleSubtree(canvas, b)).toBe(false)
      expect(canToggleSubtree(canvas, a)).toBe(true)
      expect(canToggleSubtree(canvas, root)).toBe(true)
      expect(toggleSubtree(canvas, b, 5)).toBe(canvas)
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
      const shown = setNoteShown(canvas, subtreeTargets(canvas, a), true, 2)
      expect(isSubtreeAllExpandNext(shown, a)).toBe(true)
      expect(isSubtreeExpandNext(shown, a)).toBe(false)
      const next = toggleSubtreeAll(shown, a, 5)
      expect(next.nodes[a1].collapsed).toBe(false)
      expect(isNoteShown(next.nodes[a1])).toBe(true)
      expect(relationsOf(next)[relation].noteDisplay).toBeUndefined()
    })

    it('全部已展開時收合：只收合選取節點，子孫收合狀態不變，備註全部收起', () => {
      const { canvas, a, a1 } = withGrandchild()
      const expanded = toggleSubtreeAll(canvas, a, 5)
      expect(isSubtreeAllExpandNext(expanded, a)).toBe(false)
      const next = toggleSubtreeAll(expanded, a, 6)
      expect(next.nodes[a].collapsed).toBe(true)
      expect(next.nodes[a1].collapsed).toBe(false)
      expect(isNoteShown(next.nodes[a])).toBe(false)
      expect(isNoteShown(next.nodes[a1])).toBe(false)
      expect(isSubtreeAllExpandNext(next, a)).toBe(true)
    })

    it('根節點不收合，只切換備註；沒有子節點也沒有備註時不改變', () => {
      const { canvas, root, a1, b } = withGrandchild()
      const expanded = toggleSubtreeAll(canvas, root, 5)
      const next = toggleSubtreeAll(expanded, root, 6)
      expect(next.nodes[root].collapsed).toBeFalsy()
      expect(isNoteShown(next.nodes[a1])).toBe(false)
      expect(toggleSubtreeAll(canvas, b, 5)).toBe(canvas)
      expect(toggleSubtreeAll(canvas, 'missing', 5)).toBe(canvas)
    })
  })
})
