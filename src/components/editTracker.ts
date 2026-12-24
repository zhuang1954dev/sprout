import type { EditInfo, EditKind, EditState } from '../core/editStep'
import { contentEquals } from '../core/content'
import type { Segment } from '../core/model'

/** 編輯區的一次改動 */
export type Edit = Omit<EditInfo, 'target'>

const lengthOf = (content: Segment[]) => content.reduce((sum, segment) => sum + (segment.type === 'text' ? segment.text.length : 1), 0)

/** 瀏覽器輸入事件的種類；貼上、拖放等其他輸入各算一步 */
export function editKindOf(inputType: string): EditKind {
  if (inputType === 'insertLineBreak' || inputType === 'insertParagraph') return 'newline'
  if (inputType === 'insertText' || inputType === 'insertReplacementText' || inputType === 'insertCompositionText') return 'insert'
  return inputType.startsWith('delete') && inputType !== 'deleteByCut' && inputType !== 'deleteByDrag' ? 'delete' : 'other'
}

interface Start {
  kind: EditKind
  selection: [number, number]
}

/**
 * 記錄編輯區的每次輸入：改動前後的內容與游標。
 * 輸入法選字中只回報內容（onDraft），選字結束才算輸入（onEdit）
 */
export function createEditTracker(read: () => EditState, onEdit: (edit: Edit) => void, onDraft: (content: Segment[]) => void) {
  let last: EditState = { content: [], selection: [0, 0] }
  /** 瀏覽器即將進行的輸入 */
  let pending: Start | null = null
  /** 輸入法選字開始時的游標 */
  let composing: Start | null = null
  /** 編輯器自己的操作（例如縮排）進行中：過程中的輸入事件合為一次 */
  let operating = false
  let changed = false

  const record = (start: Start | null) => {
    pending = null
    const before: EditState = { content: last.content, selection: start?.selection ?? last.selection }
    const after = read()
    last = after
    if (contentEquals(before.content, after.content)) onDraft(after.content)
    else onEdit({ kind: start?.kind ?? 'other', before, after })
  }

  /** 結束輸入法選字，把選字的結果算成一次輸入 */
  const settle = () => {
    if (!composing) return
    const start = composing
    composing = null
    const replacing = start.selection[0] !== start.selection[1]
    record(!replacing && lengthOf(read().content) < lengthOf(last.content) ? { ...start, kind: 'delete' } : start)
  }

  return {
    /** 編輯區的內容由外部放入或取代之後，重新以目前的內容為準 */
    reset(state: EditState = read()) {
      last = state
      pending = null
      composing = null
    },
    beforeInput(inputType: string) {
      if (!operating && !composing) pending = { kind: editKindOf(inputType), selection: read().selection }
    },
    input() {
      if (operating) changed = true
      else if (composing) onDraft(read().content)
      else record(pending)
    },
    compositionStart() {
      composing = { kind: 'insert', selection: read().selection }
    },
    settle,
    /** 執行編輯器自己的操作，整個操作算一次輸入 */
    operate<T>(kind: EditKind, run: () => T): T {
      if (operating) return run()
      settle()
      const { selection } = read()
      operating = true
      changed = false
      try {
        return run()
      } finally {
        operating = false
        if (changed) record({ kind, selection })
      }
    },
  }
}

export type EditTracker = ReturnType<typeof createEditTracker>

/** 把編輯區的輸入事件交給 tracker；瀏覽器自己的復原與重做改由 onHistory 處理。回傳解除的函式 */
export function listenEdits(el: HTMLElement, tracker: EditTracker, onHistory?: (direction: 'undo' | 'redo') => void): () => void {
  const onBeforeInput = (e: InputEvent) => {
    if (onHistory && (e.inputType === 'historyUndo' || e.inputType === 'historyRedo')) {
      e.preventDefault()
      tracker.settle()
      onHistory(e.inputType === 'historyUndo' ? 'undo' : 'redo')
      return
    }
    tracker.beforeInput(e.inputType)
  }
  el.addEventListener('beforeinput', onBeforeInput)
  el.addEventListener('compositionstart', tracker.compositionStart)
  el.addEventListener('compositionend', tracker.settle)
  return () => {
    el.removeEventListener('beforeinput', onBeforeInput)
    el.removeEventListener('compositionstart', tracker.compositionStart)
    el.removeEventListener('compositionend', tracker.settle)
  }
}
