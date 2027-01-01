import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { Edit } from '../editTracker'
import type { EditState } from '../../core/editStep'
import { plainText } from '../../core/content'
import type { ClipNode } from '../../core/clipboardTree'
import type { EditWay } from '../../core/editWay'
import type { ImageSegment } from '../../core/model'
import { NODE_LIMIT_TEXT } from '../../core/nodeLimit'
import { EMPTY_TEXT_HISTORY, moveText, recordText } from '../../core/textHistory'
import { nodeLineOf, restoreCanvasLinks } from '../../export/markdownCanvases'
import type { DocImage } from '../../export/markdownDoc'
import { parseMarkdownDoc } from '../../export/markdownDoc'
import { getAvailableActions } from '../../store/availableActions'
import type { EditorStore } from '../../store/editorStore'
import { currentCanvas, currentFile, savedFile } from '../../store/editorStore'
import type { FileSession } from '../../store/fileSession'
import { useEditorState } from '../../store/useEditor'
import { EditActionBar } from '../edit/EditActionBar'
import type { PanelPlacement } from '../edit/EditHeader'
import { EditHeader } from '../edit/EditHeader'
import { PanelButton } from '../edit/PanelButton'
import { usePanelMenu } from '../edit/panelMenu'
import { LineBand } from '../edit/LineBand'
import { splitClass } from '../edit/panelSplit'
import { useEditPlace } from '../edit/useEditPlace'
import { useFunctionBar } from '../edit/useFunctionBar'
import { useLineSync } from '../edit/useLineSync'
import { documentAnchors } from '../lineMeasure'
import { closeEscapeLayer } from '../editorBridge'
import { SidePanel } from '../SidePanel'
import { showToast } from '../toast'
import type { DocumentEditorHandle } from './DocumentEditor'
import { DocumentEditor } from './DocumentEditor'
import { DocumentPreview, nodesInOrder } from './DocumentPreview'
import { useCanvasMarkdown } from './useCanvasMarkdown'

/** 停止輸入多久後更新心智圖 */
const PREVIEW_DELAY = 500
const EMPTY_TEXT = '內容是空的，心智圖維持上一次的結果'
const LIMIT_TEXT = `${NODE_LIMIT_TEXT}，心智圖維持上一次的結果`

interface Props {
  store: EditorStore
  session: FileSession
  placement: PanelPlacement
  /** 正在用「連結節點」選節點 */
  linking: boolean
  onClose: () => void
}

/** 整張心智圖的 Markdown：和編輯節點同一個面板；停止輸入後預覽到心智圖，關閉或改為操作心智圖時才存檔 */
export function DocumentPanel({ store, session, placement, linking, onClose }: Props) {
  const state = useEditorState(store)
  const canvas = currentCanvas(state)
  const editing = state.document !== null
  const { mode } = placement.way
  const split = splitClass(mode)
  const doc = useCanvasMarkdown(store, session.loadImage)
  const { place, formula, inUrl } = useEditPlace()
  const editor = useRef<DocumentEditorHandle>(null)
  const text = useRef('')
  const images = useRef<DocImage[]>([])
  /** 修改前的 Markdown 轉成的節點樹，用來判斷哪些節點沒有改到 */
  const source = useRef<ClipNode | null>(null)
  const history = useRef(EMPTY_TEXT_HISTORY)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const [problem, setProblem] = useState<string | null>(null)

  useLayoutEffect(() => {
    if (!doc) return
    text.current = doc.text
    images.current = doc.images
    source.current = null
    history.current = EMPTY_TEXT_HISTORY
  }, [doc])

  /** 以目前的文字更新心智圖；不能更新時回傳原因 */
  const preview = (): string | null => {
    clearTimeout(timer.current)
    const parse = (markdown: string) => parseMarkdownDoc(restoreCanvasLinks(markdown, savedFile(store.getState())), images.current, { keepBlankLines: true })
    const tree = parse(text.current)
    if (!tree) return EMPTY_TEXT
    source.current ??= doc && parse(doc.text)
    return store.previewDocument(tree, source.current ?? undefined) ? null : LIMIT_TEXT
  }
  const schedule = () => {
    clearTimeout(timer.current)
    timer.current = setTimeout(() => setProblem(preview()), PREVIEW_DELAY)
  }
  const syncHistory = () => store.setDocumentHistory({ undo: history.current.past.length > 0, redo: history.current.future.length > 0 })

  const onEdit = (next: string, edit: Edit | null) => {
    if (!edit) {
      // 輸入法選字中不更新，選字確認後才開始計時
      if (next !== text.current) clearTimeout(timer.current)
      return
    }
    text.current = next
    history.current = recordText(history.current, edit)
    store.startDocument()
    syncHistory()
    schedule()
  }

  const restore = (state: EditState) => {
    text.current = plainText(state.content)
    editor.current?.restore(state)
    syncHistory()
    schedule()
  }

  const move = (direction: 'undo' | 'redo'): boolean => {
    editor.current?.settle()
    const moved = moveText(history.current, direction)
    if (!moved) return false
    history.current = moved.history
    restore(moved.state)
    return true
  }

  const settle = () => {
    editor.current?.settle()
    const reason = preview()
    setProblem(null)
    if (reason) showToast(reason)
  }

  const latest = useRef({ settle, move })
  useLayoutEffect(() => {
    latest.current = { settle, move }
  })
  useEffect(() => {
    const unregister = store.registerDocument({ settle: () => latest.current.settle(), move: (direction) => latest.current.move(direction) })
    return () => {
      store.commitDocument()
      unregister()
    }
  }, [store])

  const close = () => {
    store.commitDocument()
    onClose()
  }

  const copy = () => {
    editor.current?.settle()
    void Promise.resolve()
      .then(() => navigator.clipboard.writeText(text.current))
      .then(
        () => showToast('已複製'),
        () => showToast('無法複製，請手動選取文字'),
      )
  }

  const imageText = ({ assetId, width, height }: ImageSegment) => {
    const used = new Set(images.current.map((image) => image.path))
    let n = images.current.length + 1
    while (used.has(`images/${n}.png`)) n++
    const image = { path: `images/${n}.png`, assetId, width, height }
    images.current = [...images.current, image]
    return `![圖片 ${width}x${height}](${image.path})`
  }

  const sync = useLineSync({
    text: () => text.current,
    resultAnchors: (scroller, lines) =>
      documentAnchors(
        scroller,
        lines,
        nodesInOrder(canvas).map(({ node }) => node),
      ),
    content: canvas,
  })

  const disabled = mode === 'render'
  const functionBar = useFunctionBar()
  const menu = usePanelMenu((kind) => {
    if (kind === 'way') return true
    if (kind === 'convert') return place === 'selection' && !disabled
    return kind !== 'noteType' && place === 'formula' && !disabled
  })
  // 焦點不在編輯區時（例如按標題列的按鈕展開選項後），Esc 也先收起選項
  const menuOpen = menu.kind !== null
  useEffect(() => {
    if (!menuOpen) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.isComposing || !closeEscapeLayer()) return
      e.preventDefault()
      e.stopImmediatePropagation()
    }
    window.addEventListener('keydown', onKeyDown, true)
    return () => window.removeEventListener('keydown', onKeyDown, true)
  }, [menuOpen])

  const changeWay = (patch: Partial<EditWay>) => {
    // 編輯區要隱藏時先存檔
    if (patch.mode === 'render') store.commitDocument()
    placement.onWayChange(patch)
  }

  /** 畫布上選取的節點；修改 Markdown 時不標示 */
  const markedId = editing ? null : state.selectedId
  const markedLine = useMemo(
    () => (doc && markedId && canvas.nodes[markedId] ? nodeLineOf(currentFile(store.getState()), canvas, markedId) : null),
    [doc, markedId, canvas, store],
  )

  return (
    <SidePanel
      ref={null}
      title="整張 Markdown"
      onClose={close}
      panel="edit"
      keepFocus
      fullScreenOnMobile
      header={
        <EditHeader
          name={`${canvas.title}（整張）`}
          placement={{ ...placement, onWayChange: changeWay }}
          history={getAvailableActions(state)}
          onMove={(direction) => store[direction]()}
          onCopy={copy}
          menu={menu}
          functionBar={functionBar}
          onClose={close}
        />
      }
    >
      <div className="flex h-full flex-col">
        <div data-panel-foot className="flex flex-none flex-col mobile:order-last">
          <EditActionBar
            place={place}
            menu={menu}
            saveImage={session.saveImage}
            formula={formula}
            sourceOnly={mode === 'source'}
            disabled={disabled}
            inUrl={inUrl}
            linking={linking}
            shown={functionBar.shown}
            pinned={<PanelButton icon="copy" label="複製" title="複製整張 Markdown" onClick={copy} />}
          />
        </div>
        {problem && (
          <p role="alert" className="m-0 flex-none border-b border-b-line bg-danger-bg px-4 py-2.25 text-13 text-danger">
            {problem}
          </p>
        )}
        <div className={`flex min-h-0 flex-1 ${split.area}`}>
          {mode !== 'render' && (
            <div ref={sync.sourceRef} className="relative min-h-0 min-w-0 flex-1 overflow-y-auto">
              {doc && (
                <DocumentEditor
                  ref={editor}
                  store={store}
                  session={session}
                  doc={doc}
                  markedLine={markedLine}
                  onEdit={onEdit}
                  imageText={imageText}
                  onMove={(direction) => store[direction]()}
                  onClose={close}
                />
              )}
              <LineBand band={sync.bands?.source} />
            </div>
          )}
          {mode !== 'source' && (
            <div
              ref={sync.resultRef}
              aria-label="渲染結果"
              className={`relative box-border min-h-0 min-w-0 flex-1 overflow-y-auto px-4 py-3 text-left whitespace-pre-wrap text-ink [overflow-wrap:anywhere] ${split.result}`}
            >
              <DocumentPreview canvas={canvas} tags={currentFile(state).tags} markedId={markedId} loadImage={session.loadImage} />
              <LineBand band={sync.bands?.result} />
            </div>
          )}
        </div>
      </div>
    </SidePanel>
  )
}
