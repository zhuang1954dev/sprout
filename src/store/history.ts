import type { EditInfo } from '../core/editStep'
import { canMergeEdit, createEditStep, mergeCanvasChanges, mergeEditSteps } from '../core/editStep'
import type { MindFile } from '../core/model'
import type { Step, StepLocation } from '../core/step'
import { createStep, hasChanges, redoStep, undoStep } from '../core/step'
import { stepsWithoutConflict } from '../core/stepConflict'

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

/** 記錄一步；內容沒有變動（檔名、所屬資料夾、釘選不算）時只更新檔案，不新增紀錄；session 為編輯中的修改所屬的編輯 */
export function commit(history: History, next: MindFile, at: StepLocation, session?: string): History {
  if (next === history.present) return history
  const step = createStep(history.present, next, at)
  if (!step) return { ...history, present: next }
  return { past: [...history.past, session === undefined ? step : { ...step, session }].slice(-HISTORY_LIMIT), present: next, future: [] }
}

/**
 * 記錄編輯中的輸入；依規則和前一步合成一步（退回後再輸入時開始新的一步）。session 為這次編輯的 ID
 */
export function commitEdit(history: History, next: MindFile, at: StepLocation, edit: EditInfo, session: string): History {
  const step = createEditStep(history.present, next, at, edit, session)
  if (!step) return history
  const previous = history.past.at(-1)
  if (previous && history.future.length === 0 && canMergeEdit(previous, step)) {
    return { past: [...history.past.slice(0, -1), mergeEditSteps(previous, step)], present: next, future: [] }
  }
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

/** 換成合併其他裝置修改後的檔案：移除和修改的項目有關的步驟，其他步驟保留 */
export function rebase(history: History, present: MindFile): History {
  const keep = (steps: Step[]) => stepsWithoutConflict(steps, history.present, present)
  return { past: keep(history.past.toReversed()).reverse(), present, future: keep(history.future) }
}

export function canUndo(history: History): boolean {
  return history.past.length > 0
}

export function canRedo(history: History): boolean {
  return history.future.length > 0
}

/** 編輯中能否退回：只退到這次編輯剛開始的內容，更早的步驟要結束編輯後才能退回 */
export function canUndoEditing(history: History, session: string): boolean {
  return history.past.at(-1)?.session === session
}

export function canRedoEditing(history: History, session: string): boolean {
  return history.future[0]?.session === session
}

/** 結束編輯時的整理（例如移除空備註的類型）併入這次編輯的最後一步；這次編輯沒有步驟時不整理 */
export function amendEditing(history: History, next: MindFile, session: string): History {
  const last = history.past.at(-1)
  const step = last?.session === session ? createStep(history.present, next, last.at) : null
  if (!last || !step) return history
  return { ...history, past: [...history.past.slice(0, -1), { ...last, canvases: mergeCanvasChanges(last, step) }], present: next }
}

/** 結束編輯：這次編輯的步驟留在紀錄中，移除沒有改到檔案的步驟，以及只有編輯區才需要的內容 */
export function endEditing(history: History, session: string): History {
  const settle = (steps: Step[]) =>
    steps.some((step) => step.session === session)
      ? steps.flatMap((step) => {
          if (step.session !== session) return [step]
          const { at, canvases, tags, tagTypes, defaultTagType } = step
          return hasChanges(step) ? [{ at, canvases, tags, tagTypes, ...(defaultTagType && { defaultTagType }) }] : []
        })
      : steps
  const past = settle(history.past)
  const future = settle(history.future)
  return past === history.past && future === history.future ? history : { ...history, past, future }
}
