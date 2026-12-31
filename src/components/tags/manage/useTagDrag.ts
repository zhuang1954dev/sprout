import type { RefObject } from 'react'
import { usePointerDrag } from '../../page/usePointerDrag'

/** 放置目標加上這個屬性，值為類型 ID */
export const DROP_ATTRIBUTE = 'data-tag-type'

const typeAt = ({ x, y }: { x: number; y: number }) =>
  document.elementFromPoint(x, y)?.closest(`[${DROP_ATTRIBUTE}]`)?.getAttribute(DROP_ATTRIBUTE) ?? null

/** 拖曳標籤到另一個類型；scroller 為拖到邊緣時自動捲動的清單 */
export function useTagDrag(scroller: RefObject<HTMLElement | null>, onDrop: (tagId: string, typeId: string) => void) {
  return usePointerDrag<string, string>({
    scroller,
    targetAt: typeAt,
    onDrop: (tagId, typeId) => {
      if (typeId) onDrop(tagId, typeId)
    },
  })
}
