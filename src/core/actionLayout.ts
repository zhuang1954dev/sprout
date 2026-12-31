/** 節點動作列、「⋯」（手機「更多」）可以放的動作 */
export type NodeActionId =
  | 'edit'
  | 'addChild'
  | 'addSibling'
  | 'delete'
  | 'moveTo'
  | 'moveUp'
  | 'moveDown'
  | 'copy'
  | 'cut'
  | 'paste'
  | 'formula'
  | 'image'
  | 'relation'
  | 'tag'
  | 'style'
  | 'unifyWidth'
  | 'resetWidth'
  | 'collapse'
  | 'subtree'
  | 'subtreeAll'
  | 'note'

export type ActionDevice = 'desktop' | 'mobile'

export interface ActionGroup {
  name: string
  actions: readonly NodeActionId[]
}

/** 所有動作的分組；「⋯」依此順序列出沒有放在動作列上的動作 */
export const ACTION_GROUPS: readonly ActionGroup[] = [
  { name: '節點', actions: ['edit', 'addChild', 'addSibling', 'delete'] },
  { name: '移動節點', actions: ['moveTo', 'moveUp', 'moveDown'] },
  { name: '剪貼簿', actions: ['copy', 'cut', 'paste'] },
  { name: '插入內容', actions: ['formula', 'image', 'relation', 'tag'] },
  { name: '外觀', actions: ['style', 'unifyWidth', 'resetWidth'] },
  { name: '收合與備註', actions: ['collapse', 'subtree', 'subtreeAll', 'note'] },
]

/** 動作列的預設排列；「⋯」固定在最右邊，不在排列中 */
export const DEFAULT_ACTION_BAR: Record<ActionDevice, readonly NodeActionId[]> = {
  desktop: ['edit', 'style', 'tag', 'relation', 'collapse'],
  mobile: ['edit', 'addChild', 'addSibling', 'style', 'collapse'],
}

/** 「⋯」的內容：沒有放在動作列上的動作，沒有動作的分組不列出 */
export function moreGroups(bar: readonly NodeActionId[]): ActionGroup[] {
  return ACTION_GROUPS.map(({ name, actions }) => ({ name, actions: actions.filter((id) => !bar.includes(id)) })).filter(
    ({ actions }) => actions.length > 0,
  )
}

/** 電腦「⋯」分成左右兩欄，第二欄的分組 */
const RIGHT_COLUMN = ['剪貼簿', '外觀', '收合與備註']

export function groupColumns(groups: readonly ActionGroup[]): [ActionGroup[], ActionGroup[]] {
  return [groups.filter(({ name }) => !RIGHT_COLUMN.includes(name)), groups.filter(({ name }) => RIGHT_COLUMN.includes(name))]
}
