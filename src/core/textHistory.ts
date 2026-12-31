import type { EditInfo, EditState } from './editStep'
import { continuesEdit } from './editStep'

type TextEdit = Omit<EditInfo, 'target'>

/** 一段文字的編輯紀錄：不寫進檔案的復原紀錄（例如修改整張 Markdown 時） */
export interface TextHistory {
  past: TextEdit[]
  future: TextEdit[]
}

export const EMPTY_TEXT_HISTORY: TextHistory = { past: [], future: [] }

const TEXT_HISTORY_LIMIT = 500

/** 記錄一次輸入；連續打字、連續刪除合成一步，規則同編輯節點 */
export function recordText({ past, future }: TextHistory, edit: TextEdit): TextHistory {
  const previous = past.at(-1)
  if (previous && future.length === 0 && continuesEdit(previous, edit)) {
    return { past: [...past.slice(0, -1), { ...edit, before: previous.before }], future: [] }
  }
  return { past: [...past, edit].slice(-TEXT_HISTORY_LIMIT), future: [] }
}

/** 退回或重做一步，state 為要放回編輯區的內容與游標；沒有步驟時回傳 null */
export function moveText({ past, future }: TextHistory, direction: 'undo' | 'redo'): { history: TextHistory; state: EditState } | null {
  const edit = direction === 'undo' ? past.at(-1) : future[0]
  if (!edit) return null
  return direction === 'undo'
    ? { history: { past: past.slice(0, -1), future: [edit, ...future] }, state: edit.before }
    : { history: { past: [...past, edit], future: future.slice(1) }, state: edit.after }
}
