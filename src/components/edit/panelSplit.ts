import type { PanelMode } from '../../core/editWay'

/** 打字區與結果的排列：area 為外層的方向，兩邊一樣大；result 為結果與打字區之間的分隔線 */
export function splitClass(mode: PanelMode): { area: string; result: string } {
  return {
    area: mode === 'stacked' ? 'flex-col *:basis-1/2' : mode === 'sideBySide' ? '*:basis-1/2' : '',
    result: mode === 'stacked' ? 'border-t border-t-line' : mode === 'sideBySide' ? 'border-l border-l-line' : '',
  }
}
