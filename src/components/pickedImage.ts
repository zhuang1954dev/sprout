import { useSyncExternalStore } from 'react'

/** 結果中點選的圖片要加上的外框；放在顯示結果的元素上 */
export const PICKED_IMAGE_CLASS =
  '[&_.mind-image]:cursor-pointer [&_.mind-image[data-picked]]:rounded-sm [&_.mind-image[data-picked]]:outline-3 [&_.mind-image[data-picked]]:outline-accent'

/** 編輯中點選的是結果裡的第幾張圖片（依顯示順序）；結果在編輯面板或節點上，「調整圖片」都在編輯面板 */
let picked: number | null = null
const listeners = new Set<() => void>()

export function pickImage(next: number | null) {
  if (next === picked) return
  picked = next
  listeners.forEach((listener) => listener())
}

const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => void listeners.delete(listener)
}

export const usePickedImage = () => useSyncExternalStore(subscribe, () => picked)

/** 點到的是第幾張圖片；沒有點到圖片時為 null */
export function imageAt(images: readonly Element[], target: EventTarget): number | null {
  const image = target instanceof Element ? target.closest('.mind-image') : null
  const index = image ? images.indexOf(image) : -1
  return index < 0 ? null : index
}

export function markPickedImage(images: readonly Element[], index: number | null) {
  images.forEach((element, n) => element.toggleAttribute('data-picked', n === index))
}
