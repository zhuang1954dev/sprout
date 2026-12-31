import { describe, expect, it } from 'vitest'
import { ACTION_GROUPS, DEFAULT_ACTION_BAR, groupColumns, moreGroups } from './actionLayout'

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
