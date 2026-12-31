import { describe, expect, it } from 'vitest'
import type { NodeActionId } from './actionLayout'
import {
  ACTION_GROUPS,
  DEFAULT_ACTION_BAR,
  DEFAULT_TOOLBAR,
  groupColumns,
  insertIndexAt,
  mergeToolbar,
  moreGroups,
  parseToolbar,
  placeAction,
  setBar,
} from './actionLayout'

const names = (bar: Parameters<typeof moreGroups>[0]) => Object.fromEntries(moreGroups(bar).map(({ name, actions }) => [name, actions]))

describe('動作列的排列', () => {
  it('電腦的「⋯」列出沒有放在動作列上的動作', () => {
    expect(names(DEFAULT_ACTION_BAR.desktop)).toEqual({
      節點: ['addChild', 'addSibling', 'delete'],
      移動節點: ['moveTo', 'moveUp', 'moveDown'],
      剪貼簿: ['copy', 'cut', 'paste'],
      插入內容: ['formula', 'image'],
      外觀: ['unifyWidth', 'resetWidth'],
      收合與備註: ['subtree', 'subtreeAll', 'note'],
    })
  })

  it('手機的「更多」：子節點、同層在動作列上，關聯線、標籤在「更多」', () => {
    const more = names(DEFAULT_ACTION_BAR.mobile)
    expect(more['節點']).toEqual(['delete'])
    expect(more['插入內容']).toEqual(['formula', 'image', 'relation', 'tag'])
  })

  it('每個動作只屬於一個分組，動作列加「⋯」包含全部動作', () => {
    const all = ACTION_GROUPS.flatMap(({ actions }) => actions)
    expect(new Set(all).size).toBe(all.length)
    for (const bar of Object.values(DEFAULT_ACTION_BAR)) {
      expect([...bar, ...moreGroups(bar).flatMap(({ actions }) => actions)].sort()).toEqual([...all].sort())
    }
  })

  it('分組的動作都在動作列上時不列出該分組', () => {
    expect(names(['moveTo', 'moveUp', 'moveDown'])).not.toHaveProperty('移動節點')
  })

  it('電腦分成左右兩欄', () => {
    const [left, right] = groupColumns(moreGroups(DEFAULT_ACTION_BAR.desktop))
    expect(left.map(({ name }) => name)).toEqual(['節點', '移動節點', '插入內容'])
    expect(right.map(({ name }) => name)).toEqual(['剪貼簿', '外觀', '收合與備註'])
  })
})

describe('排列的儲存', () => {
  const bar = (actions: NodeActionId[], updatedAt: number) => ({ actions, updatedAt })

  it('一邊改電腦、另一邊改手機，合併後兩邊都保留', () => {
    const a = setBar(DEFAULT_TOOLBAR, 'desktop', ['edit', 'delete'], 10)
    const b = setBar(DEFAULT_TOOLBAR, 'mobile', ['edit'], 20)
    const merged = { desktop: bar(['edit', 'delete'], 10), mobile: bar(['edit'], 20) }
    expect(mergeToolbar(a, b)).toEqual(merged)
    expect(mergeToolbar(b, a)).toEqual(merged)
  })

  it('同一種裝置都改過時以較晚的為準；沒有較新的內容時回傳原本的設定', () => {
    const a = setBar(DEFAULT_TOOLBAR, 'desktop', ['edit'], 10)
    const b = setBar(DEFAULT_TOOLBAR, 'desktop', ['delete'], 20)
    expect(mergeToolbar(a, b).desktop.actions).toEqual(['delete'])
    expect(mergeToolbar(b, a)).toBe(b)
  })

  it('排列相同時不更新修改時間', () => {
    expect(setBar(DEFAULT_TOOLBAR, 'desktop', [...DEFAULT_ACTION_BAR.desktop], 10)).toBe(DEFAULT_TOOLBAR)
  })

  it('不認得、重複的動作略過；可以是空的排列', () => {
    const value = { desktop: { actions: ['edit', 'edit', 'fly', 3], updatedAt: 5 }, mobile: { actions: [], updatedAt: 6 } }
    expect(parseToolbar(value)).toEqual({ desktop: bar(['edit'], 5), mobile: bar([], 6) })
  })

  it('一份結構不符時只有那一份改用預設；兩份都不符時不採用', () => {
    expect(parseToolbar({ desktop: { actions: 'edit', updatedAt: 5 }, mobile: { actions: ['edit'], updatedAt: 6 } })).toEqual({
      desktop: DEFAULT_TOOLBAR.desktop,
      mobile: bar(['edit'], 6),
    })
    expect(parseToolbar({ desktop: {}, mobile: null })).toBeUndefined()
    expect(parseToolbar(undefined)).toBeUndefined()
  })
})

describe('編輯工具列', () => {
  it('加入、換位置、移除', () => {
    const bar = DEFAULT_ACTION_BAR.desktop
    expect(placeAction(bar, 'delete', 1)).toEqual(['edit', 'delete', 'style', 'tag', 'relation', 'collapse'])
    expect(placeAction(bar, 'edit', 2)).toEqual(['style', 'tag', 'edit', 'relation', 'collapse'])
    expect(placeAction(bar, 'tag', null)).toEqual(['edit', 'style', 'relation', 'collapse'])
  })

  /** 兩列：第一列三個按鈕，第二列一個 */
  const rects = [
    { x: 0, y: 0, width: 50, height: 36 },
    { x: 50, y: 0, width: 50, height: 36 },
    { x: 100, y: 0, width: 50, height: 36 },
    { x: 0, y: 38, width: 50, height: 36 },
  ]

  it('以按鈕的中間決定插在前面或後面', () => {
    expect(insertIndexAt({ x: 70, y: 18 }, rects)).toBe(1)
    expect(insertIndexAt({ x: 80, y: 18 }, rects)).toBe(2)
  })

  it('換列時先算完上一列', () => {
    expect(insertIndexAt({ x: 10, y: 50 }, rects)).toBe(3)
    expect(insertIndexAt({ x: 60, y: 50 }, rects)).toBe(4)
  })

  it('指標在工具列邊緣外時以最近的那一列計算；沒有按鈕時為 0', () => {
    expect(insertIndexAt({ x: 80, y: -10 }, rects)).toBe(2)
    expect(insertIndexAt({ x: 60, y: 90 }, rects)).toBe(4)
    expect(insertIndexAt({ x: 60, y: 10 }, [])).toBe(0)
  })
})
