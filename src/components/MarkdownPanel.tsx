import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { latexRegion } from '../core/latexContext'
import type { EditorStore } from '../store/editorStore'
import { currentCanvas, currentFile } from '../store/editorStore'
import type { FileSession } from '../store/fileSession'
import { downloadBlob } from '../export/download'
import { exportFileName } from '../export/fileName'
import type { DocImage } from '../export/markdownDoc'
import { imageAssetIds } from '../export/jsonFile'
import type { CanvasDoc } from '../export/markdownCanvases'
import { restoreCanvasLinks, toMarkdownExport, imageExtension } from '../export/markdownCanvases'
import { parseMarkdownDoc } from '../export/markdownDoc'
import { createZip } from '../export/zip'
import { textareaTarget } from './latexTarget'
import { panelBackdrop, panelButton, panelHeader, panelHeading } from './ui'
import { useLatexAssist } from './useLatexAssist'

interface Props {
  store: EditorStore
  session: FileSession
  onClose: () => void
}


/** 檢視、複製、編輯後套用目前畫布的完整 Markdown，或匯出為 zip（每個畫布一個 md＋images/） */
export function MarkdownPanel({ store, session, onClose }: Props) {
  const [text, setText] = useState<string | null>(null)
  const [images, setImages] = useState<DocImage[]>([])
  const [docs, setDocs] = useState<CanvasDoc[]>([])
  const [status, setStatus] = useState<string | null>(null)
  const textarea = useRef<HTMLTextAreaElement>(null)
  const latex = useLatexAssist(() => textarea.current && textareaTarget(textarea.current, true), latexRegion)
  const dismissList = useRef(latex.dismiss)
  useLayoutEffect(() => {
    dismissList.current = latex.dismiss
  })

  useEffect(() => {
    let active = true
    const file = currentFile(store.getState())
    const canvas = currentCanvas(store.getState())
    void Promise.all(
      imageAssetIds(file).map(async (id) => [id, (await session.loadImage(id))?.type ?? ''] as const),
    ).then((types) => {
      if (!active) return
      const typeOf = new Map(types)
      const exported = toMarkdownExport(file, (id) => imageExtension(typeOf.get(id) ?? ''))
      setText(exported.docs.find((doc) => doc.canvasId === canvas.id)?.text ?? '')
      setDocs(exported.docs)
      setImages(exported.images)
    })
    return () => {
      active = false
    }
  }, [store, session])

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      e.stopImmediatePropagation()
      // 自動完成清單出現時只關閉清單
      if (dismissList.current()) e.preventDefault()
      else onClose()
    }
    window.addEventListener('keydown', onKeyDown, true)
    return () => window.removeEventListener('keydown', onKeyDown, true)
  }, [onClose])

  const copy = async () => {
    if (text === null) return
    try {
      await navigator.clipboard.writeText(text)
      setStatus('已複製')
    } catch {
      setStatus('無法複製，請手動選取文字')
    }
  }

  const apply = () => {
    if (text === null) return
    const tree = parseMarkdownDoc(restoreCanvasLinks(text, currentFile(store.getState())), images)
    if (!tree) {
      setStatus('內容是空的，無法套用')
      return
    }
    if (store.replaceTree(tree)) onClose()
  }

  const exportZip = async () => {
    if (text === null) return
    setStatus('匯出中…')
    try {
      const title = currentFile(store.getState()).title
      const canvasId = currentCanvas(store.getState()).id
      const encoder = new TextEncoder()
      // 目前畫布用視窗中（可能已修改）的內容
      const entries = docs.map((doc) => ({
        name: doc.fileName,
        data: encoder.encode(doc.canvasId === canvasId ? text : doc.text),
      }))
      for (const image of images) {
        const blob = await session.loadImage(image.assetId)
        if (blob) entries.push({ name: image.path, data: new Uint8Array(await blob.arrayBuffer()) })
      }
      const zip = createZip(entries)
      downloadBlob(exportFileName(title, 'zip'), new Blob([zip], { type: 'application/zip' }))
      setStatus(null)
    } catch {
      setStatus('匯出失敗，請再試一次')
    }
  }

  return (
    <>
      <div className={panelBackdrop} onClick={onClose} />
      <div
        className="fixed top-1/2 left-1/2 z-21 flex h-[min(--spacing(160),calc(100vh_-_--spacing(20)))] w-[min(--spacing(190),calc(100vw_-_--spacing(8)))] -translate-1/2 flex-col rounded-md border border-line bg-white shadow-panel mobile:top-[var(--app-top,0)] mobile:left-0 mobile:h-[var(--app-height,100%)] mobile:w-full mobile:translate-none mobile:rounded-none mobile:border-0 mobile:shadow-none"
        role="dialog" aria-label="Markdown">
        <div className={`flex ${panelHeader}`}>
          <span className={panelHeading}>Markdown</span>
          <button type="button" className={panelButton} onClick={onClose}>
            關閉
          </button>
        </div>
        <textarea
          ref={textarea}
          aria-label="Markdown 內容"
          className="m-0 flex-1 resize-none overflow-auto border-none px-3 py-2.5 font-mono text-14 leading-[1.6] whitespace-pre-wrap outline-none wrap-anywhere mobile:text-16"
          value={text ?? '載入中…'}
          disabled={text === null}
          spellCheck={false}
          onChange={(e) => {
            setText(e.target.value)
            setStatus(null)
            latex.onInput(e.nativeEvent as InputEvent)
          }}
          onSelect={latex.onSelect}
          onKeyDown={latex.onKeyDown}
          onBlur={latex.close}
        />
        {latex.list}
        <div className="flex items-center justify-end gap-1.5 border-t border-t-line-soft px-2.5 py-2 mobile:px-3 mobile:py-2.5">
          {status && <span className="flex-1 text-13 text-muted">{status}</span>}
          <button type="button" className={panelButton} disabled={text === null} onClick={() => void copy()}>
            複製
          </button>
          <button type="button" className={panelButton} disabled={text === null} onClick={() => void exportZip()}>
            匯出 zip
          </button>
          <button type="button" className="cursor-pointer rounded-sm border border-accent bg-accent px-2.5 py-1 font-family-inherit text-13 text-white hover:enabled:bg-hover disabled:cursor-default disabled:border-line-soft disabled:text-faint mobile:min-h-10" disabled={text === null} onClick={apply}>
            套用
          </button>
        </div>
      </div>
    </>
  )
}
