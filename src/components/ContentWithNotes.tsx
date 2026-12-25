import type { NodeStyle, Segment } from '../core/model'
import { noteBlocks, splitNoteLines } from '../core/noteLines'
import type { LoadImage } from './imageUrl'
import { noteBoxClass, noteBoxStyle } from './nodeAppearance'
import { NodeContent } from './NodeContent'

/** 渲染結果：節點文字，下方依序疊放 `>` 行組成的備註框（依空行分框）；文字超過寬度時換行，公式、圖片放不下時框跟著變寬 */
export function ContentWithNotes({ content, noteStyle, loadImage }: { content: Segment[]; noteStyle: NodeStyle; loadImage: LoadImage }) {
  const { content: body, note } = splitNoteLines(content)
  const blocks = noteBlocks(note)
  return (
    <>
      <NodeContent content={body} loadImage={loadImage} />
      {blocks.length > 0 && (
        <div className="mt-1 flex flex-col gap-1">
          {blocks.map((block, i) => (
            <div key={i} className={`mind-note-box min-w-min ${noteBoxClass(noteStyle, true)}`} style={noteBoxStyle(noteStyle)}>
              <NodeContent content={block} loadImage={loadImage} />
            </div>
          ))}
        </div>
      )}
    </>
  )
}
