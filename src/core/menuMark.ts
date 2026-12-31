import type { ShortcutAction } from './shortcuts'

/** 「選單」情境的動作 */
export type MenuAction = Extract<ShortcutAction, 'previousOption' | 'nextOption' | 'runOption'>

/** 選單按「上一項」「下一項」後標示第幾項；marked 為 -1 表示還沒有標示，這時標示第一項；到頭尾時接到另一端 */
export function markedIndex(marked: number, count: number, offset: 1 | -1): number {
  if (count === 0) return -1
  return marked < 0 ? 0 : (marked + offset + count) % count
}
