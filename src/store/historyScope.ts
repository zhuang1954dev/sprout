import type { Step } from '../core/step'
import type { History } from './history'

/** 只能退回與重做建立之後的修改，例如在「整理標籤」只退回打開這一頁之後的修改 */
export interface HistoryScope {
  canUndo(history: History): boolean
  canRedo(history: History): boolean
}

export function createHistoryScope({ past, future }: History): HistoryScope {
  const earlier = new Set<Step>([...past, ...future])
  const isNew = (step: Step | undefined) => step !== undefined && !earlier.has(step)
  return {
    canUndo: (history) => isNew(history.past.at(-1)),
    canRedo: (history) => isNew(history.future[0]),
  }
}
