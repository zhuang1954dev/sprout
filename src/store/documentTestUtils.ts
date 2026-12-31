import type { ClipNode } from '../core/clipboardTree'
import type { EditorStore } from './editorStore'

/** 測試用：以新的節點樹取代目前畫布，同修改整張 Markdown 後結束；超過節點上限時回傳 false */
export function replaceAll(store: EditorStore, root: ClipNode): boolean {
  store.startDocument()
  const updated = store.previewDocument(root)
  store.commitDocument()
  return updated
}
