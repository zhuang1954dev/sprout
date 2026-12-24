import type { Segment, TextAlign } from '../core/model'
import type { ContentPiece, TableBlock, TableRow } from '../core/table'
import { contentBlocks } from '../core/table'
import { TABLE_CLASS, cellClass, inlineHtml, needsTrailingFiller } from './contentDom'
import { renderFormula } from './formula'
import type { LoadImage } from './imageUrl'
import { NodeImageView } from './NodeImageView'

function Pieces({ pieces, loadImage, cell = false }: { pieces: ContentPiece[]; loadImage: LoadImage; cell?: boolean }) {
  return pieces.map(({ segment, index, offset }) => {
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
      case 'formula':
        return (
          <span
            key={index}
            className="inline-block leading-[normal] whitespace-nowrap"
            data-segment={index}
            dangerouslySetInnerHTML={{ __html: renderFormula(segment.latex) }}
          />
        )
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

export function NodeContent({ content, loadImage }: { content: Segment[]; loadImage: LoadImage }) {
  return (
    <>
      {contentBlocks(content).map((block, i) =>
        block.type === 'table' ? (
          <Table key={i} table={block} loadImage={loadImage} />
        ) : (
          <Pieces key={i} pieces={block.pieces} loadImage={loadImage} />
        ),
      )}
      {needsTrailingFiller(content) && '​'}
    </>
  )
}
