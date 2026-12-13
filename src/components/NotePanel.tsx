import { useEffect, useRef, useState } from 'react'
import type { MouseEvent, ReactNode } from 'react'
import { plainText, removeSegment, resizeImage } from '../core/content'
import type { Segment } from '../core/model'
import { noteOf, noteTypeIdOf } from '../core/note'
import { noteTypeOf } from '../core/noteTypes'
import { relationsOf } from '../core/relations'
import type { EditorStore } from '../store/editorStore'
import { currentCanvas } from '../store/editorStore'
import type { FileSession } from '../store/fileSession'
import { useEditorState } from '../store/useEditor'
import type { EditPanelMode } from '../storage/editPanelMode'
import type { ContentEditorActions } from './contentEditor'
import { EditToolbar } from './EditToolbar'
import { followLink, PREVIEW_DELAY_MS } from './followLink'
import { ImagePreview } from './ImagePreview'
import { ImageTools } from './ImageTools'
import { clickedImage } from './clickedImage'
import { NodeContent } from './NodeContent'
import { ModeSwitch } from './ModeSwitch'
import { NoteEditor } from './NoteEditor'
import { useNoteTypes } from './noteTypeContext'
import { noteTargetOf } from './panelContent'
import { SidePanel } from './SidePanel'
import { usePanelMode } from './usePanelMode'

interface Props {
  store: EditorStore
  session: FileSession
  onClose: () => void
  /** 顯示標題列的關閉按鈕（右側欄有切換列時由切換列關閉） */
  closable?: boolean
  /** 手機標題列的「編輯／備註」切換（編輯節點時） */
  tabs?: ReactNode
}

const EMPTY: Segment[] = []

/** 備註面板：跟著選取切換到該節點或關聯線的備註；桌面在右側欄上半部，手機全螢幕 */
export function NotePanel({ store, session, onClose, closable = true, tabs }: Props) {
  const [mode, setMode] = usePanelMode()
  const ref = useRef<HTMLElement>(null)
  const state = useEditorState(store)
  const canvas = currentCanvas(state)
  const target = noteTargetOf(state)
  const note = (target && noteOf(canvas, target)) ?? EMPTY
  const noteTypes = useNoteTypes()
  /** 類型已被刪除時顯示為無類型 */
  const typeId = target ? noteTypeOf(noteTypes, noteTypeIdOf(canvas, target))?.id : undefined
  const canvasId = canvas.id
  const kind = target?.kind
  const id = target?.id

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && store.getState().editingId === null) onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [store, onClose])

  const save = (content: Segment[]) => {
    if (kind && id) store.setNote({ kind, id }, content, canvasId)
  }

  const subject = !target
    ? null
    : target.kind === 'node'
      ? `節點：${plainText(canvas.nodes[target.id]?.content ?? []) || '（空白）'}`
      : `關聯線：${relationsOf(canvas)[target.id]?.label || '（沒有標籤）'}`

  return (
    <SidePanel
      ref={ref}
      title="備註"
      onClose={onClose}
      fullScreenOnMobile
      closable={closable}
      mobileTitle={tabs}
      headerExtra={<ModeSwitch mode={mode} onChange={setMode} />}
    >
      {!target ? (
        <p className="m-0 px-4 py-3 text-12 text-subtle">請先選取節點或關聯線</p>
      ) : (
        <div className="flex h-full flex-col">
          <div className="flex flex-none items-center gap-2 px-4 pt-2">
            <p className="m-0 min-w-0 flex-1 truncate text-12 text-subtle">{subject}</p>
            <select
              aria-label="備註類型"
              className="max-w-[50%] flex-none cursor-pointer rounded-sm border border-line bg-white px-1.5 py-0.5 font-family-inherit text-12 text-ink outline-none focus:border-accent mobile:min-h-8 mobile:text-14"
              value={typeId ?? ''}
              onChange={(e) => {
                if (kind && id) store.setNoteType({ kind, id }, e.target.value || undefined, canvasId)
              }}
            >
              <option value="">無類型</option>
              {noteTypes.types.map((type) => (
                <option key={type.id} value={type.id}>
                  {type.name}
                </option>
              ))}
            </select>
          </div>
          <div className="min-h-0 flex-1">
            <NoteBody
              key={`${canvasId}:${target.kind}:${target.id}`}
              note={note}
              store={store}
              session={session}
              mode={mode}
              onSave={save}
              onClose={onClose}
            />
          </div>
        </div>
      )}
    </SidePanel>
  )
}

interface BodyProps {
  note: Segment[]
  store: EditorStore
  session: FileSession
  mode: EditPanelMode
  onSave: (content: Segment[]) => void
  onClose: () => void
}

/** 依顯示模式顯示原始碼編輯區、渲染結果或兩者；渲染結果中點連結跳轉、點圖片預覽 */
function NoteBody({ note, store, session, mode, onSave, onClose }: BodyProps) {
  const timerRef = useRef<number | null>(null)
  const editorRef = useRef<ContentEditorActions | null>(null)
  const [draft, setDraft] = useState(note)
  const [shown, setShown] = useState(note)
  const [preview, setPreview] = useState<string | null>(null)
  const [imageAt, setImageAt] = useState<number | null>(null)
  const picked = imageAt === null ? undefined : draft[imageAt]
  // 備註在編輯器以外改變（例如復原）時，渲染結果跟著更新
  if (shown !== note) {
    setShown(note)
    setDraft(note)
  }

  const cancelTimer = () => {
    if (timerRef.current !== null) window.clearTimeout(timerRef.current)
    timerRef.current = null
  }
  useEffect(() => cancelTimer, [])

  /** 點圖片開啟圖片調整；點連結跳轉 */
  const onClick = (e: MouseEvent<HTMLDivElement>) => {
    const image = clickedImage(e.currentTarget, e.target, draft)
    cancelTimer()
    if (image !== null) {
      setImageAt(image)
      return
    }
    const href = (e.target as Element).closest<HTMLElement>('.mind-link')?.dataset.href
    if (!href) return
    timerRef.current = window.setTimeout(() => {
      timerRef.current = null
      followLink(store, href)
    }, PREVIEW_DELAY_MS)
  }

  return (
    <div className="flex h-full flex-col">
      {mode !== 'render' && <EditToolbar target={() => editorRef.current} saveImage={session.saveImage} />}
      <div className="relative flex min-h-0 flex-1 mobile:flex-col">
        {mode !== 'render' && (
          <div className="min-h-0 min-w-0 flex-1 overflow-y-auto">
            <NoteEditor
              note={note}
              store={store}
              loadImage={session.loadImage}
              saveImage={session.saveImage}
              onSave={onSave}
              onDraft={setDraft}
              onEscape={onClose}
              actionsRef={editorRef}
            />
          </div>
        )}
        {mode !== 'source' && (
          <div
            aria-label="備註（渲染結果）"
            className={`box-border min-h-0 min-w-0 flex-1 overflow-y-auto px-4 py-3 text-left text-14 leading-6 whitespace-pre-wrap text-ink select-text mobile:text-16 [overflow-wrap:anywhere] [&_.mind-image]:cursor-pointer ${
              mode === 'both' ? 'border-l border-l-divider bg-surface mobile:border-t mobile:border-l-0 mobile:border-t-divider' : ''
            }`}
            onClick={onClick}
          >
            {draft.length > 0 ? (
              <div className="mind-note-view">
                <NodeContent content={draft} loadImage={session.loadImage} />
              </div>
            ) : (
              <span className="text-faint">{mode === 'render' ? '沒有備註' : '（空白）'}</span>
            )}
          </div>
        )}
        {imageAt !== null && picked?.type === 'image' && mode !== 'source' && (
          <ImageTools
            key={imageAt}
            image={picked}
            onResize={(width) => onSave(resizeImage(draft, imageAt, width))}
            onPreview={() => setPreview(picked.assetId)}
            onDelete={() => {
              setImageAt(null)
              onSave(removeSegment(draft, imageAt))
            }}
            onClose={() => setImageAt(null)}
          />
        )}
      </div>
      {preview && <ImagePreview assetId={preview} loadImage={session.loadImage} onClose={() => setPreview(null)} />}
    </div>
  )
}
