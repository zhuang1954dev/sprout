import type { Point, Rect } from './viewport'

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

/** 一種裝置的排列；updatedAt 為 0 表示還沒調整過 */
export interface BarLayout {
  actions: readonly NodeActionId[]
  updatedAt: number
}

/** 電腦與手機各一份排列，修改時間分開記錄（ADR 0018） */
export type ToolbarLayouts = Record<ActionDevice, BarLayout>

export const DEFAULT_TOOLBAR: ToolbarLayouts = {
  desktop: { actions: DEFAULT_ACTION_BAR.desktop, updatedAt: 0 },
  mobile: { actions: DEFAULT_ACTION_BAR.mobile, updatedAt: 0 },
}

const ALL_ACTIONS = new Set<unknown>(ACTION_GROUPS.flatMap(({ actions }) => actions))

function parseBar(value: unknown): BarLayout | undefined {
  if (typeof value !== 'object' || value === null) return undefined
  const { actions, updatedAt } = value as Record<string, unknown>
  if (!Array.isArray(actions) || typeof updatedAt !== 'number' || !Number.isFinite(updatedAt)) return undefined
  return { actions: [...new Set(actions)].filter((id): id is NodeActionId => ALL_ACTIONS.has(id)), updatedAt }
}

/** 驗證儲存的排列：不認得或重複的動作略過，結構不符的那一份改用預設；兩份都不符時回傳 undefined */
export function parseToolbar(value: unknown): ToolbarLayouts | undefined {
  if (typeof value !== 'object' || value === null) return undefined
  const desktop = parseBar((value as Record<string, unknown>).desktop)
  const mobile = parseBar((value as Record<string, unknown>).mobile)
  if (!desktop && !mobile) return undefined
  return { desktop: desktop ?? DEFAULT_TOOLBAR.desktop, mobile: mobile ?? DEFAULT_TOOLBAR.mobile }
}

/** 電腦與手機分開比對，各自以修改時間較晚的為準；base 都較新（或相同）時回傳 base 本身 */
export function mergeToolbar(base: ToolbarLayouts, other: ToolbarLayouts): ToolbarLayouts {
  const desktop = other.desktop.updatedAt > base.desktop.updatedAt ? other.desktop : base.desktop
  const mobile = other.mobile.updatedAt > base.mobile.updatedAt ? other.mobile : base.mobile
  return desktop === base.desktop && mobile === base.mobile ? base : { desktop, mobile }
}

/** 更換一種裝置的排列；排列相同時回傳原本的設定 */
export function setBar(layouts: ToolbarLayouts, device: ActionDevice, actions: readonly NodeActionId[], now: number): ToolbarLayouts {
  const current = layouts[device].actions
  if (current.length === actions.length && current.every((id, i) => id === actions[i])) return layouts
  return { ...layouts, [device]: { actions, updatedAt: now } }
}

/** 把動作放到第 index 個（不計入它自己）；index 為 null 時移除 */
export function placeAction(bar: readonly NodeActionId[], id: NodeActionId, index: number | null): NodeActionId[] {
  const rest = bar.filter((item) => item !== id)
  return index === null ? rest : [...rest.slice(0, index), id, ...rest.slice(index)]
}

/** 指標在依序排列（可能換列）的按鈕之間的位置：在它前面的按鈕數；指標在第一列上方或最後一列下方時，以那一列計算 */
export function insertIndexAt(point: Point, rects: readonly Rect[]): number {
  const top = Math.min(...rects.map(({ y }) => y))
  const bottom = Math.max(...rects.map(({ y, height }) => y + height))
  const at = { x: point.x, y: Math.max(top, Math.min(point.y, bottom)) }
  return rects.filter(({ x, y, width, height }) => y + height < at.y || (y <= at.y && x + width / 2 < at.x)).length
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
