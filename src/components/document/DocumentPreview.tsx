import { memo, useEffect, useRef } from 'react'
import type { Canvas, MindNode, NodeStyle, Tag } from '../../core/model'
import { resolveNoteStyle } from '../../core/note'
import type { LoadImage } from '../imageUrl'
import { noteBoxClass, noteBoxStyle } from '../nodeAppearance'
import { NodeContent } from '../NodeContent'
import { useNoteTypes } from '../noteTypeContext'
import { solidTagStyle } from '../tags/solidTagStyle'

interface Props {
  canvas: Canvas
  tags: Record<string, Tag> | undefined
  /** 以底色標示並捲到看得見的節點 */
  markedId: string | null
  loadImage: LoadImage
}

/** 標題最多 6 級，更深的節點在 Markdown 中是清單 */
const LIST_DEPTH = 6

/** 由上到下的節點與層級；收合的也列出 */
export function nodesInOrder(canvas: Canvas): { node: MindNode; depth: number }[] {
  const result: { node: MindNode; depth: number }[] = []
  const stack = [{ id: canvas.rootId, depth: 0 }]
  while (stack.length > 0) {
    const { id, depth } = stack.pop()!
    const node = canvas.nodes[id]
    result.push({ node, depth })
    for (let i = node.children.length - 1; i >= 0; i--) stack.push({ id: node.children[i], depth: depth + 1 })
  }
  return result
}

/** 整張 Markdown 的渲染結果：依標題層級由上到下列出畫布上的節點 */
export function DocumentPreview({ canvas, tags, markedId, loadImage }: Props) {
  const ref = useRef<HTMLDivElement>(null)
  const noteTypes = useNoteTypes()
  useEffect(() => {
    if (markedId) ref.current?.querySelector(`[data-document-node="${CSS.escape(markedId)}"]`)?.scrollIntoView({ block: 'nearest' })
  }, [markedId])
  return (
    <div ref={ref} className="flex flex-col items-start">
      {nodesInOrder(canvas).map(({ node, depth }) => (
        <Row key={node.id} node={node} depth={depth} tags={tags} noteStyle={node.note && resolveNoteStyle(node, noteTypes)} marked={node.id === markedId} loadImage={loadImage} />
      ))}
    </div>
  )
}

interface RowProps {
  node: MindNode
  depth: number
  tags: Record<string, Tag> | undefined
  noteStyle: NodeStyle | undefined
  marked: boolean
  loadImage: LoadImage
}

const sameRow = (a: RowProps, b: RowProps) =>
  a.node === b.node && a.depth === b.depth && a.marked === b.marked && a.tags === b.tags && a.loadImage === b.loadImage && JSON.stringify(a.noteStyle) === JSON.stringify(b.noteStyle)

const Row = memo(function Row({ node, depth, tags, noteStyle, marked, loadImage }: RowProps) {
  const size = depth === 0 ? 'text-18 leading-7.5' : depth === 1 ? 'mt-1.5 text-15 leading-6.5' : 'text-14 leading-6.5 mobile:text-16'
  const list = depth >= LIST_DEPTH
  return (
    <div
      data-document-node={node.id}
      className={`box-border max-w-full ${size} ${marked ? 'rounded-xs bg-accent-soft' : ''}`}
      style={list ? { paddingLeft: `calc(var(--spacing) * ${(depth - LIST_DEPTH) * 4})` } : undefined}
    >
      {list && <span className="text-faint">• </span>}
      {node.content.length > 0 ? <NodeContent content={node.content} loadImage={loadImage} /> : <span className="text-faint">（空白）</span>}
      {(node.tags ?? []).map(
        (id) =>
          tags?.[id] && (
            <span key={id} className="ml-1 inline-block rounded-full border px-1.5 text-12 leading-4.5 whitespace-nowrap" style={solidTagStyle(tags[id].color)}>
              {tags[id].name}
            </span>
          ),
      )}
      {node.note && noteStyle && (
        <div className={`mind-note-box mt-1 mb-1 min-w-min ${noteBoxClass(noteStyle, true)}`} style={noteBoxStyle(noteStyle)}>
          <NodeContent content={node.note} loadImage={loadImage} />
        </div>
      )}
    </div>
  )
}, sameRow)
