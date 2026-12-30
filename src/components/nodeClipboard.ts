import { useEffect } from 'react'
import type { ClipNode, ClipRelation } from '../core/clipboardTree'
import { extractRelations, extractTree } from '../core/clipboardTree'
import { typeOfTag } from '../core/tagTypes'
import type { EditorStore } from '../store/editorStore'
import { currentCanvas, currentFile } from '../store/editorStore'
import type { ClipData, ImageIo } from './clipboardContent'
import { treeToMarkdown } from '../export/markdownDoc'
import { localizeRelations, localizeTrees, payloadHtml, plainTextTrees, readPayload } from './clipboardContent'
import { imageFromClipboard, storeImage } from './imageFile'
import { isTextInput } from './useShortcuts'

/** 選取節點的分支轉成剪貼簿內容；沒有選取時回傳 null */
export function selectedClipData(store: EditorStore): ClipData | null {
  const state = store.getState()
  const file = currentFile(state)
  const tree = state.selectedId ? extractTree(currentCanvas(state), state.selectedId, file.tags, (tag) => typeOfTag(file, tag).name) : null
  if (!tree) return null
  const text = treeToMarkdown(tree).text
  const relations = extractRelations(currentCanvas(state), [tree])
  return { text, html: payloadHtml({ kind: 'nodes', fileId: file.id, trees: [tree], relations }, text) }
}

/** 剪下：根節點只複製不刪除 */
export function cutSelected(store: EditorStore): ClipData | null {
  const data = selectedClipData(store)
  if (data) store.deleteSelected()
  return data
}

/** 貼上為選取節點的子節點 */
export async function pasteAsChildren(store: EditorStore, io: ImageIo, data: ClipData): Promise<void> {
  const state = store.getState()
  const parentId = state.selectedId
  if (!parentId) return
  const fileId = currentFile(state).id
  const payload = readPayload(data.html)
  let trees: ClipNode[]
  let relations: ClipRelation[] = []
  if (payload) {
    trees = await localizeTrees(payload, fileId, io)
    relations = await localizeRelations(payload, fileId, io)
  } else if (data.image) {
    trees = [{ content: [await storeImage(io.save, data.image)], style: {}, collapsed: false, children: [] }]
  } else trees = plainTextTrees(data.html, data.text)
  // 讀取期間換了檔案或刪掉節點時不貼上
  if (currentFile(store.getState()).id !== fileId) return
  store.pasteChildren(parentId, trees, relations)
}

function hasTextSelection(): boolean {
  const selection = window.getSelection()
  return selection !== null && !selection.isCollapsed
}

/** 未編輯時的 Ctrl/⌘+C／X／V：複製、剪下分支，貼上為子節點；整頁開著時 enabled 為 false */
export function useNodeClipboard(store: EditorStore, io: ImageIo, enabled: boolean) {
  useEffect(() => {
    if (!enabled) return
    const skip = (e: ClipboardEvent) =>
      store.getState().editingId !== null || isTextInput(e.target) || hasTextSelection() || !e.clipboardData

    const write = (e: ClipboardEvent, data: ClipData | null) => {
      if (!data) return
      e.preventDefault()
      e.clipboardData!.setData('text/plain', data.text)
      e.clipboardData!.setData('text/html', data.html)
    }
    const onCopy = (e: ClipboardEvent) => {
      if (!skip(e)) write(e, selectedClipData(store))
    }
    const onCut = (e: ClipboardEvent) => {
      if (!skip(e)) write(e, cutSelected(store))
    }
    const onPaste = (e: ClipboardEvent) => {
      if (skip(e) || !store.getState().selectedId) return
      e.preventDefault()
      const clipboard = e.clipboardData!
      void pasteAsChildren(store, io, {
        text: clipboard.getData('text/plain'),
        html: clipboard.getData('text/html'),
        image: imageFromClipboard(clipboard),
      }).catch(() => undefined)
    }
    window.addEventListener('copy', onCopy)
    window.addEventListener('cut', onCut)
    window.addEventListener('paste', onPaste)
    return () => {
      window.removeEventListener('copy', onCopy)
      window.removeEventListener('cut', onCut)
      window.removeEventListener('paste', onPaste)
    }
  }, [store, io, enabled])
}
