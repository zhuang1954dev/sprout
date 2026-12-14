import { imageIndex } from '../core/content'
import type { Segment } from '../core/model'

/** 渲染結果中點到的圖片在內容中的位置；沒有點到圖片時為 null；order 為圖片依顯示順序在內容中的位置（顯示順序與內容不同時傳入） */
export function clickedImage(pane: Element, target: EventTarget, content: Segment[], order?: number[]): number | null {
  const image = target instanceof Element ? target.closest('.mind-image') : null
  if (!image) return null
  const n = [...pane.querySelectorAll('.mind-image')].indexOf(image)
  const index = order ? (order[n] ?? -1) : imageIndex(content, n)
  return index < 0 ? null : index
}
