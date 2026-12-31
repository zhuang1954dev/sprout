import { useEffect, useRef, useState } from 'react'
import type { PointerEvent as ReactPointerEvent, RefObject } from 'react'
import type { Point } from '../../core/viewport'
import { NO_SHORTCUTS, useOverlay } from './overlays'

/** 觸控按住多久開始拖曳；太短會和捲動混淆 */
const LONG_PRESS_MS = 400
/** 滑鼠移動多少開始拖曳；觸控在開始拖曳前移動超過時視為捲動 */
const MOVE_THRESHOLD = 6
/** 拖到清單邊緣多近時自動捲動，以及每次捲動的距離 */
const SCROLL_EDGE = 56
const SCROLL_STEP = 8

/** 拖曳中的項目、指標的位置與目前指到的目標 */
export interface PointerDrag<Item, Target> extends Point {
  item: Item
  target: Target | null
}

interface Options<Item, Target> {
  /** 指標所在的放置目標；不在任何目標上時為 null */
  targetAt: (point: Point, item: Item) => Target | null
  /** 放開；target 為 null 表示放在目標以外 */
  onDrop: (item: Item, target: Target | null) => void
  /** 拖到邊緣時自動捲動的清單 */
  scroller: RefObject<HTMLElement | null>
  /** 清單捲動的方向；左右捲動時，指標要在清單的高度範圍內才捲動 */
  axis?: 'x' | 'y'
}

/** 每次捲動的距離；不在邊緣時為 0 */
function scrollStep(list: HTMLElement, at: Point, axis: 'x' | 'y'): number {
  const { top, bottom, left, right } = list.getBoundingClientRect()
  if (axis === 'x' && (at.y < top || at.y > bottom)) return 0
  const [value, start, end] = axis === 'x' ? [at.x, left, right] : [at.y, top, bottom]
  return value < start + SCROLL_EDGE ? -SCROLL_STEP : value > end - SCROLL_EDGE ? SCROLL_STEP : 0
}

/** 拖曳項目到目標：滑鼠直接拖，觸控按住後拖；Esc 取消 */
export function usePointerDrag<Item, Target>(options: Options<Item, Target>) {
  const [drag, setDrag] = useState<PointerDrag<Item, Target> | null>(null)
  const stop = useRef<(() => void) | null>(null)
  const dragged = useRef(false)
  const latest = useRef(options)
  useEffect(() => {
    latest.current = options
  })

  useOverlay({ close: () => stop.current?.(), shortcuts: NO_SHORTCUTS }, drag !== null)
  useEffect(() => () => stop.current?.(), [])

  const start = (item: Item, e: ReactPointerEvent) => {
    if (e.button !== 0 || !e.isPrimary) return
    stop.current?.()
    dragged.current = false
    const { pointerId } = e
    const from = { x: e.clientX, y: e.clientY }
    const at = { ...from }
    const isTouch = e.pointerType !== 'mouse'
    let active = false
    let frame = 0

    const update = () => setDrag({ item, ...at, target: latest.current.targetAt(at, item) })
    const scroll = () => {
      const { scroller, axis = 'y' } = latest.current
      const list = scroller.current
      if (list) {
        const position = axis === 'x' ? 'scrollLeft' : 'scrollTop'
        const before = list[position]
        list[position] += scrollStep(list, at, axis)
        if (list[position] !== before) update()
      }
      frame = requestAnimationFrame(scroll)
    }
    const begin = () => {
      active = true
      dragged.current = true
      update()
      frame = requestAnimationFrame(scroll)
    }
    const timer = isTouch ? window.setTimeout(begin, LONG_PRESS_MS) : undefined

    const onMove = (move: PointerEvent) => {
      if (move.pointerId !== pointerId) return
      at.x = move.clientX
      at.y = move.clientY
      if (active) update()
      else if (Math.hypot(at.x - from.x, at.y - from.y) > MOVE_THRESHOLD) {
        if (isTouch) finish()
        else begin()
      }
    }
    const onUp = (up: PointerEvent) => {
      if (up.pointerId !== pointerId) return
      const dropped = active
      const target = active ? latest.current.targetAt({ x: up.clientX, y: up.clientY }, item) : null
      finish()
      if (dropped) latest.current.onDrop(item, target)
    }
    const onCancel = (e: PointerEvent) => {
      if (e.pointerId === pointerId) finish()
    }
    // 拖曳中不捲動頁面
    const onTouchMove = (touch: TouchEvent) => {
      if (active && touch.cancelable) touch.preventDefault()
    }
    const finish = () => {
      window.clearTimeout(timer)
      cancelAnimationFrame(frame)
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onCancel)
      window.removeEventListener('touchmove', onTouchMove)
      stop.current = null
      setDrag(null)
    }
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onCancel)
    window.addEventListener('touchmove', onTouchMove, { passive: false })
    stop.current = finish
  }

  return { drag, start, /** 剛才的按下是拖曳，不算點選 */ wasDragged: () => dragged.current }
}
