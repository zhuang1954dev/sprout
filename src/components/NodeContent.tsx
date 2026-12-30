import type { Segment, TextAlign } from '../core/model'
import type { CodeBlock, ContentPiece, TableBlock, TableRow } from '../core/table'
import { contentBlocks } from '../core/table'
import { CODE_CLASS, TABLE_CLASS, ZERO_WIDTH_SPACE, cellClass, codeText, displayPieces, inlineHtml, needsTrailingFiller } from './contentDom'
import { useFormulaRenderer } from './formulaRenderer'
import type { LoadImage } from './imageUrl'
import { NodeImageView } from './NodeImageView'

function Pieces({ pieces, loadImage, cell = false }: { pieces: ContentPiece[]; loadImage: LoadImage; cell?: boolean }) {
  const formulaView = useFormulaRenderer()
  return displayPieces(pieces).map(({ segment, index, offset }) => {
    switch (segment.type) {
      case 'text':
        return (
          <span
            key={index}
            className="mind-text"
            data-segment={index}
            dangerouslySetInnerHTML={{ __html: inlineHtml(segment.text, offset, cell) }}
          />
        )
      case 'formula': {
        const { className, html } = formulaView(segment.latex, segment.display)
        return <span key={index} className={className} data-segment={index} dangerouslySetInnerHTML={{ __html: html }} />
      }
      case 'image':
        return <NodeImageView key={index} image={segment} index={index} load={loadImage} />
    }
  })
}

/** 表格的一列；不顯示的儲存格中的圖片留下隱藏的佔位，讓「第幾張圖片」和內容一致 */
function Row({ row, aligns, header = false, loadImage }: { row: TableRow; aligns: TextAlign[]; header?: boolean; loadImage: LoadImage }) {
  const Cell = header ? 'th' : 'td'
  const hidden = row.extra.flatMap((cell) => cell.pieces).filter((piece) => piece.segment.type === 'image')
  return (
    <tr>
      {row.cells.map((cell, i) => (
        <Cell key={i} className={cellClass(aligns[i], header)} data-cell-segment={cell.start.segment} data-cell-offset={cell.start.offset}>
          {cell.pieces.length > 0 ? <Pieces pieces={cell.pieces} loadImage={loadImage} cell /> : '​'}
          {i === row.cells.length - 1 && hidden.map((piece) => <span key={`hidden-${piece.index}`} className="mind-image hidden" />)}
        </Cell>
      ))}
    </tr>
  )
}

function Table({ table, loadImage }: { table: TableBlock; loadImage: LoadImage }) {
  return (
    <table className={TABLE_CLASS}>
      <tbody>
        <Row row={table.header} aligns={table.aligns} header loadImage={loadImage} />
        {table.rows.map((row, i) => (
          <Row key={i} row={row} aligns={table.aligns} loadImage={loadImage} />
        ))}
      </tbody>
    </table>
  )
}

/** 程式碼區塊：原樣顯示，不解析公式與格式；每段文字記住片段編號與起點，點兩下時游標放在對應位置 */
function Code({ block, loadImage }: { block: CodeBlock; loadImage: LoadImage }) {
  return (
    <span className={CODE_CLASS}>
      {block.pieces.length === 0
        ? ZERO_WIDTH_SPACE
        : block.pieces.map(({ segment, index, offset }) => {
            const text = codeText(segment)
            if (text === null) return segment.type === 'image' ? <NodeImageView key={index} image={segment} index={index} load={loadImage} /> : null
            return (
              <span key={`${index}-${offset}`} className="mind-text" data-segment={index}>
                <span data-raw={offset}>{text}</span>
              </span>
            )
          })}
    </span>
  )
}

export function NodeContent({ content, loadImage }: { content: Segment[]; loadImage: LoadImage }) {
  return (
    <>
      {contentBlocks(content).map((block, i) =>
        block.type === 'table' ? (
          <Table key={i} table={block} loadImage={loadImage} />
        ) : block.type === 'code' ? (
          <Code key={i} block={block} loadImage={loadImage} />
        ) : (
          <Pieces key={i} pieces={block.pieces} loadImage={loadImage} />
        ),
      )}
      {needsTrailingFiller(content) && '​'}
    </>
  )
}
