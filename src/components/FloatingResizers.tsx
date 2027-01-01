import { useState } from 'react'
import type { ResizeHandle } from '../core/floatingPanel'
import { resizeRect } from '../core/floatingPanel'
import type { Rect, Size } from '../core/layout'

/** 四角放在四邊之後，重疊處以角落為準 */
const HANDLES: { handle: ResizeHandle; className: string }[] = [
  { handle: { y: 'top' }, className: 'inset-x-0 -top-1 h-2 cursor-ns-resize' },
  { handle: { y: 'bottom' }, className: 'inset-x-0 -bottom-1 h-2 cursor-ns-resize' },
  { handle: { x: 'left' }, className: 'inset-y-0 -left-1 w-2 cursor-ew-resize' },
  { handle: { x: 'right' }, className: 'inset-y-0 -right-1 w-2 cursor-ew-resize' },
  { handle: { x: 'left', y: 'top' }, className: '-top-1 -left-1 size-4 cursor-nwse-resize' },
  { handle: { x: 'right', y: 'top' }, className: '-top-1 -right-1 size-4 cursor-nesw-resize' },
  { handle: { x: 'left', y: 'bottom' }, className: '-bottom-1 -left-1 size-4 cursor-nesw-resize' },
  { handle: { x: 'right', y: 'bottom' }, className: '-right-1 -bottom-1 size-4 cursor-nwse-resize' },
]

interface Props {
  /** 開始拖曳時面板的範圍，以及可以放大到的範圍 */
  measure: () => { rect: Rect; view: Size }
  /** 面板在節點旁邊時，貼著節點的左邊與上邊不能拖曳 */
  beside?: boolean
  onChange: (rect: Rect) => void
}

/** 浮動與節點旁邊的面板調整大小的範圍（桌面） */
export function FloatingResizers({ measure, beside = false, onChange }: Props) {
  const [drag, setDrag] = useState<{ x: number; y: number; rect: Rect; view: Size } | null>(null)
  return HANDLES.filter(({ handle }) => !beside || (handle.x !== 'left' && handle.y !== 'top')).map(({ handle, className }) => (
    <div
      key={`${handle.y ?? ''}-${handle.x ?? ''}`}
      data-resize={`${handle.y ?? ''}${handle.x ?? ''}`}
      className={`absolute z-1 touch-none mobile:hidden ${className}`}
      onMouseDown={(e) => e.preventDefault()}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId)
        setDrag({ x: e.clientX, y: e.clientY, ...measure() })
      }}
      onPointerMove={(e) => {
        if (drag) onChange(resizeRect(drag.rect, handle, { x: e.clientX - drag.x, y: e.clientY - drag.y }, drag.view))
      }}
      onPointerUp={() => setDrag(null)}
      onPointerCancel={() => setDrag(null)}
    />
  ))
}
