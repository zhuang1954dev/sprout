import { useEffect, useRef, useState } from 'react'
import { imageAssetIds } from '../../export/jsonFile'
import { imageExtension, toCanvasMarkdown } from '../../export/markdownCanvases'
import type { MarkdownDoc } from '../../export/markdownDoc'
import type { EditorStore } from '../../store/editorStore'
import { currentCanvas, currentFile } from '../../store/editorStore'
import { useEditorState } from '../../store/useEditor'
import type { LoadImage } from '../imageUrl'

/** 目前畫布的 Markdown：在心智圖修改後跟著更新，修改 Markdown 時維持原樣，結束後以存檔的內容更新；圖片的檔案類型讀到之前為 null */
export function useCanvasMarkdown(store: EditorStore, loadImage: LoadImage): MarkdownDoc | null {
  const state = useEditorState(store)
  const file = currentFile(state)
  const editing = state.document !== null
  const types = useRef(new Map<string, string>())
  const [doc, setDoc] = useState<MarkdownDoc | null>(null)

  useEffect(() => {
    if (editing) return
    let active = true
    const show = () => {
      if (active) setDoc(toCanvasMarkdown(file, currentCanvas(store.getState()), (id) => imageExtension(types.current.get(id) ?? '')))
    }
    const missing = imageAssetIds(file).filter((id) => !types.current.has(id))
    if (missing.length === 0) show()
    else {
      void Promise.all(missing.map(async (id) => types.current.set(id, (await loadImage(id).catch(() => undefined))?.type ?? ''))).then(show)
    }
    return () => {
      active = false
    }
  }, [file, editing, store, loadImage])
  return doc
}
