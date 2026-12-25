import type { NodeStyle, Segment } from '../core/model'
import { splitNoteLines } from '../core/noteLines'
import type { LoadImage } from './imageUrl'
import { noteBoxClass, noteBoxStyle } from './nodeAppearance'
import { NodeContent } from './NodeContent'

/** 渲染結果：節點文字，下方為 `>` 行組成的備註框；文字超過寬度時換行，公式、圖片放不下時框跟著變寬 */
export function ContentWithNotes({ content, noteStyle, loadImage }: { content: Segment[]; noteStyle: NodeStyle; loadImage: LoadImage }) {
  const { content: body, note } = splitNoteLines(content)
  return (
    <>
      <NodeContent content={body} loadImage={loadImage} />
      {note.length > 0 && (
        <div className={`mind-note-box mt-1 min-w-min ${noteBoxClass(noteStyle, true)}`} style={noteBoxStyle(noteStyle)}>
          <NodeContent content={note} loadImage={loadImage} />
        </div>
      )}
    </>
  )
}
