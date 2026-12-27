import { useRef, useState } from 'react'
import type { PointerEvent, RefObject } from 'react'
import type { DockEdge } from '../core/floatingPanel'
import { dockEdgeAt, fitRect } from '../core/floatingPanel'
import type { Rect, Size } from '../core/layout'
import { isMobile } from './mobile'

/** 移動超過這個距離才算拖曳，避免點一下就離開邊緣 */
const DRAG_THRESHOLD = 6

interface Drag {
  rect: Rect
  /** 放開後會停靠的邊緣 */
  edge: DockEdge | null
}

interface Options {
  /** 畫布與面板所在的區域 */
  area: RefObject<HTMLElement | null>
  view: Size
  /** 浮動時的大小 */
  size: Size
  onDock: (edge: DockEdge) => void
  onFloat: (rect: Rect) => void
}

export interface TitleDragHandlers {
  onPointerDown: (e: PointerEvent<HTMLElement>) => void
  onPointerMove: (e: PointerEvent<HTMLElement>) => void
  onPointerUp: () => void
  onPointerCancel: () => void
}

/** 拖曳編輯面板的標題列：離開邊緣變成浮動，拖到右、左、下邊緣放開後固定 */
export function useTitleDrag({ area, view, size, onDock, onFloat }: Options) {
  const [drag, setDrag] = useState<Drag | null>(null)
  /** 按下的位置，以及指標在面板中的相對位置（水平為比例，固定時的寬度和浮動時不同） */
  const start = useRef<{ x: number; y: number; ratio: number; top: number } | null>(null)

  const cancel = () => {
    start.current = null
    setDrag(null)
  }
  const handlers: TitleDragHandlers = {
    onPointerDown: (e) => {
      const bar = e.currentTarget
      // 按鈕照常點擊；位置選單開著時，點選單外只關閉選單
      if (e.button !== 0 || isMobile() || (e.target as Element).closest('button') || bar.querySelector('[aria-expanded="true"]')) return
      const panel = bar.getBoundingClientRect()
      start.current = { x: e.clientX, y: e.clientY, ratio: (e.clientX - panel.left) / panel.width, top: e.clientY - panel.top }
      bar.setPointerCapture(e.pointerId)
    },
    onPointerMove: (e) => {
      const from = start.current
      if (!from || !area.current) return
      if (!drag && Math.hypot(e.clientX - from.x, e.clientY - from.y) < DRAG_THRESHOLD) return
      const rect = fitRect({ x: e.clientX - from.ratio * size.width, y: e.clientY - from.top, width: size.width, height: size.height }, view)
      setDrag({ rect, edge: dockEdgeAt({ x: e.clientX, y: e.clientY }, area.current.getBoundingClientRect()) })
    },
    onPointerUp: () => {
      if (drag?.edge) onDock(drag.edge)
      else if (drag) onFloat(drag.rect)
      cancel()
    },
    onPointerCancel: cancel,
  }
  return { drag, handlers, cancel }
}
