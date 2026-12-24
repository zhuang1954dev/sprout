import type { MindFile } from '../core/model'
import type { Step, StepLocation } from '../core/step'
import { createStep, redoStep, undoStep } from '../core/step'

/** 復原紀錄：目前的檔案，以及可以復原（past，最後一個最新）與重做（future，第一個最先）的步驟 */
export interface History {
  past: Step[]
  present: MindFile
  future: Step[]
}

export const HISTORY_LIMIT = 500

export function createHistory(present: MindFile): History {
  return { past: [], present, future: [] }
}

/** 記錄一步；內容沒有變動（檔名、所屬資料夾、釘選不算）時只更新檔案，不新增紀錄 */
export function commit(history: History, next: MindFile, at: StepLocation): History {
  if (next === history.present) return history
  const step = createStep(history.present, next, at)
  if (!step) return { ...history, present: next }
  return { past: [...history.past, step].slice(-HISTORY_LIMIT), present: next, future: [] }
}

export function undo(history: History, now: number = Date.now()): History {
  const step = history.past.at(-1)
  if (!step) return history
  return { past: history.past.slice(0, -1), present: undoStep(history.present, step, now), future: [step, ...history.future] }
}

export function redo(history: History, now: number = Date.now()): History {
  const [step, ...future] = history.future
  if (!step) return history
  return { past: [...history.past, step], present: redoStep(history.present, step, now), future }
}

export function canUndo(history: History): boolean {
  return history.past.length > 0
}

export function canRedo(history: History): boolean {
  return history.future.length > 0
}
