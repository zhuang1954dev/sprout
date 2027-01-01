import type { Rect, Size } from './layout'
import type { EditLock } from './model'

/** 畫布實際套用的設定：畫布有自己的設定時為準，否則跟著全域 */
export const resolveEditLock = (canvas: EditLock | undefined, global: EditLock): EditLock => canvas ?? global

/** size 中沒被 cover 蓋住的最大矩形（cover 的左、右、上或下方）；沒被蓋住或整個蓋住時為整個 size */
export function largestFreeArea(size: Size, cover: Rect | undefined): Rect {
  const whole = { x: 0, y: 0, ...size }
  if (!cover) return whole
  const left = Math.max(0, cover.x)
  const top = Math.max(0, cover.y)
  const right = Math.min(size.width, cover.x + cover.width)
  const bottom = Math.min(size.height, cover.y + cover.height)
  if (right <= left || bottom <= top) return whole
  const area = (rect: Rect) => rect.width * rect.height
  const best = [
    { x: 0, y: 0, width: left, height: size.height },
    { x: right, y: 0, width: size.width - right, height: size.height },
    { x: 0, y: 0, width: size.width, height: top },
    { x: 0, y: bottom, width: size.width, height: size.height - bottom },
  ].reduce((a, b) => (area(b) > area(a) ? b : a))
  return area(best) > 0 ? best : whole
}
