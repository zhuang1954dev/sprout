import type { Ref } from 'react'
import { useEffect, useRef, useState } from 'react'
import type { NodeStyle, Point, Relation } from '../core/model'
import { labelOf, mergeLabelNote, splitNoteLines, unitLength } from '../core/noteLines'
import { currentDraft, focusPanelOnStart, inputEditor, registerFocusTarget, subscribeDraft, typingInPanel } from './editorBridge'
import type { LoadImage } from './imageUrl'
import { NodeContent } from './NodeContent'
import { noteBoxClass, noteBoxStyle } from './nodeAppearance'

interface Props {
  ref: Ref<HTMLDivElement>
  relation: Relation
  noteStyle: NodeStyle
  /** 進入編輯時游標在標籤中的位置；沒有時放在標籤最後 */
  caret: number | null
  /** 換成可以在線上打字的編輯方式時，游標要放回的位置 */
  onCaret: (caret: number) => void
  /** 標籤第一行中心（畫布座標） */
  at: Point
  /** 標籤文字的高度與框線 */
  offset: number
  loadImage: LoadImage
}

/** 面板在標籤旁邊時，線上只顯示標籤的結果，跟著編輯面板即時更新；還沒有內容時不顯示 */
export function RelationLabelPreview({ ref, relation, noteStyle, caret, onCaret, at, offset, loadImage }: Props) {
  const [content, setContent] = useState(() => currentDraft() ?? mergeLabelNote(relation.label, relation.note))
  useEffect(() => subscribeDraft((next) => setContent(next)), [])

  const start = useRef({ caret, content, onCaret })
  /** 進入編輯時，或原本在線上的輸入框打字時，焦點交給面板的相同位置 */
  useEffect(() => {
    const initial = start.current
    const end = initial.caret ?? unitLength([{ type: 'text', text: labelOf(initial.content) }])
    let selection: [number, number] = inputEditor()?.selection?.() ?? [end, end]
    const keep = (from: number, to: number) => {
      selection = [from, to]
      initial.onCaret(from)
    }
    const unregister = registerFocusTarget('node', { selection: () => selection, focusAt: keep, keepSelection: keep, passive: () => true })
    if (!typingInPanel()) focusPanelOnStart()
    return unregister
  }, [])

  const label = labelOf(content)
  const { note } = splitNoteLines(content)
  if (!label.trim() && note.length === 0) return null
  return (
    <div
      ref={ref}
      aria-label="關聯線標籤"
      className="mind-relation-preview pointer-events-none absolute z-2 flex -translate-x-1/2 flex-col rounded-md border border-accent bg-white px-1.5 text-13 leading-5 text-ink"
      style={{ left: at.x, top: at.y - offset }}
    >
      {label.trim() && <div className="text-center whitespace-pre">{label}</div>}
      {note.length > 0 && (
        <div className={`${label.trim() ? 'mt-1 ' : ''}${noteBoxClass(noteStyle)}`} style={noteBoxStyle(noteStyle)}>
          <NodeContent content={note} loadImage={loadImage} />
        </div>
      )}
    </div>
  )
}
