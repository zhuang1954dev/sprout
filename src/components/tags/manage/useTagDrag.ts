import { useEffect, useRef, useState } from 'react'
import type { PointerEvent as ReactPointerEvent, RefObject } from 'react'
import { NO_SHORTCUTS, useOverlay } from '../../page/overlays'

/** 觸控按住多久開始拖曳；太短會和捲動混淆 */
const LONG_PRESS_MS = 400
/** 滑鼠移動多少開始拖曳；觸控在開始拖曳前移動超過時視為捲動 */
const MOVE_THRESHOLD = 6
/** 拖到清單上下邊緣多近時自動捲動，以及每次捲動的距離 */
const SCROLL_EDGE = 56
const SCROLL_STEP = 8

/** 放置目標加上這個屬性，值為類型 ID */
export const DROP_ATTRIBUTE = 'data-tag-type'

export interface TagDrag {
  tagId: string
  x: number
  y: number
  /** 目前指到的類型 */
  typeId: string | null
}

const typeAt = (x: number, y: number) =>
  document.elementFromPoint(x, y)?.closest(`[${DROP_ATTRIBUTE}]`)?.getAttribute(DROP_ATTRIBUTE) ?? null

/** 拖曳標籤到另一個類型：滑鼠直接拖，觸控按住後拖；Esc 取消。scroller 為拖到邊緣時自動捲動的清單 */
export function useTagDrag(scroller: RefObject<HTMLElement | null>, onDrop: (tagId: string, typeId: string) => void) {
  const [drag, setDrag] = useState<TagDrag | null>(null)
  const stop = useRef<(() => void) | null>(null)
  const dragged = useRef(false)

  const cancel = () => stop.current?.()
  useOverlay({ close: cancel, shortcuts: NO_SHORTCUTS }, drag !== null)
  useEffect(() => () => stop.current?.(), [])

  const start = (tagId: string, e: ReactPointerEvent) => {
    if (e.button !== 0 || !e.isPrimary) return
    stop.current?.()
    dragged.current = false
    const { pointerId } = e
    const from = { x: e.clientX, y: e.clientY }
    const at = { ...from }
    const isTouch = e.pointerType !== 'mouse'
    let active = false
    let frame = 0

    const update = () => setDrag({ tagId, ...at, typeId: typeAt(at.x, at.y) })
    const scroll = () => {
      const list = scroller.current
      if (list) {
        const { top, bottom } = list.getBoundingClientRect()
        const step = at.y < top + SCROLL_EDGE ? -SCROLL_STEP : at.y > bottom - SCROLL_EDGE ? SCROLL_STEP : 0
        const before = list.scrollTop
        if (step) list.scrollTop += step
        if (list.scrollTop !== before) update()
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
      const typeId = active ? typeAt(up.clientX, up.clientY) : null
      finish()
      if (typeId) onDrop(tagId, typeId)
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
