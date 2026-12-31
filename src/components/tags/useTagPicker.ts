import { useState } from 'react'
import type { MindNode, Tag } from '../../core/model'
import type { TagChoices } from '../../core/tagChoices'
import { hasInnerSpace, tagChoices } from '../../core/tagChoices'
import { exceedsTagLimit, MAX_FILE_TAGS, MAX_NODE_TAGS, nextTagColor, nodeTags, normalizeTagName } from '../../core/tags'
import type { EditorStore } from '../../store/editorStore'
import { currentFile } from '../../store/editorStore'
import { useEditorState } from '../../store/useEditor'
import { showToast } from '../toast'

export const SPACE_ERROR = '標籤名稱不能有空白'

export interface TagPicker {
  nodeId: string | undefined
  input: string
  setInput: (input: string) => void
  /** 顯示在輸入框旁邊的原因 */
  error: string | null
  /** 節點已有 10 個標籤：不能再貼上，仍可拿掉 */
  full: boolean
  choices: TagChoices
  isOn: (tag: Tag) => boolean
  /** 貼上或拿掉標籤 */
  toggle: (tag: Tag) => void
  /** 貼上輸入的名稱，沒有這個標籤時新增 */
  submit: () => void
}

/** 替節點貼標籤的狀態與動作，節點上的輸入框與標籤清單共用；換節點時清空輸入；newColors 為新標籤依序使用的顏色 */
export function useTagPicker(store: EditorStore, node: MindNode | undefined, newColors: () => readonly string[]): TagPicker {
  const file = currentFile(useEditorState(store))
  const [draft, setDraft] = useState({ nodeId: node?.id, input: '', rejected: false })
  const { input, rejected } = draft.nodeId === node?.id ? draft : { input: '', rejected: false }
  const update = (next: { input: string; rejected: boolean }) => setDraft({ nodeId: node?.id, ...next })
  const on = new Set(node ? nodeTags(file.tags, node).map((tag) => tag.id) : [])
  const full = on.size >= MAX_NODE_TAGS

  return {
    nodeId: node?.id,
    input,
    setInput: (next) => update({ input: next, rejected: rejected && hasInnerSpace(next) }),
    error: full ? `最多 ${MAX_NODE_TAGS} 個標籤` : rejected ? SPACE_ERROR : null,
    full,
    choices: tagChoices(file, input),
    isOn: (tag) => on.has(tag.id),
    toggle: (tag) => {
      if (!node) return
      store.setNodeTag(node.id, tag.id, !on.has(tag.id))
      update({ input: '', rejected: false })
    },
    submit: () => {
      if (!node || full) return
      if (hasInnerSpace(input)) {
        update({ input, rejected: true })
        return
      }
      if (!normalizeTagName(input)) return
      if (exceedsTagLimit(file, input)) {
        showToast(`每個檔案最多 ${MAX_FILE_TAGS} 個標籤`)
        return
      }
      store.addTag(node.id, input, nextTagColor(file, newColors()))
      update({ input: '', rejected: false })
    },
  }
}
