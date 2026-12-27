import type { Rect, Size } from './layout'
import type { TagAlign, TagPlacement, TextAlign } from './model'

/** 膠囊群組與內容、與節點框線的間距 */
export const TAG_GAP = 4
/** 框線上的膠囊靠左／靠右時，離節點邊緣的距離 */
export const BORDER_TAG_INSET = 8

/** 同一位置的膠囊排成的群組大小 */
export interface TagGroupSize extends Size {
  placement: TagPlacement
  align: TagAlign
}

/** 節點外的膠囊超出節點框的距離 */
export interface Margin {
  top: number
  right: number
  bottom: number
  left: number
}

/** 節點與膠囊的排列；位置都相對於節點框左上角 */
export interface TagFrame {
  size: Size
  content: Rect
  groups: { placement: TagPlacement; rect: Rect }[]
  /** 展開的備註框；沒有展開時省略 */
  note?: Rect
  margin: Margin
}

/** 內容左邊的空白佔剩餘寬度的比例 */
const ALIGN_RATIO: Record<TextAlign, number> = { left: 0, center: 0.5, right: 1 }

const aligned = (align: TagAlign, start: number, span: number, length: number) =>
  align === 'start' ? start : align === 'end' ? start + span - length : start + (span - length) / 2

const groupOf = (groups: readonly TagGroupSize[], placement: TagPlacement) => groups.find((group) => group.placement === placement)

const sidePart = (group: TagGroupSize | undefined) => (group ? group.width + TAG_GAP : 0)

/** 固定寬度節點的內容換行寬度：扣掉內距、框線與節點內左右邊的膠囊 */
export function contentWrapWidth(width: number, chromeX: number, groups: readonly TagGroupSize[]): number {
  return width - chromeX * 2 - sidePart(groupOf(groups, 'inside-left')) - sidePart(groupOf(groups, 'inside-right'))
}

/**
 * 排列節點內容與膠囊群組：節點內的膠囊在內距內、內容的上下左右；節點外的在框外 4px；
 * 框線上的中線對齊上、下框線，在節點內的一半加 4px 不放內容。chrome 為內距加框線；width 為固定寬度（含 chrome）；
 * note 為展開的備註框，放在節點內、內容與節點內下方膠囊的下方 4px，寬度撐滿節點內部；
 * content 高度為 0 時（節點沒有文字）不留內容的位置與間隔；
 * contentAlign 為節點的對齊設定，節點內部比內容寬時內容依此靠左、置中或靠右
 */
export function arrangeTags(content: Size, chrome: { x: number; y: number }, groups: readonly TagGroupSize[], width?: number, note?: Size, contentAlign: TextAlign = 'center'): TagFrame {
  const top = groupOf(groups, 'inside-top')
  const bottom = groupOf(groups, 'inside-bottom')
  const left = groupOf(groups, 'inside-left')
  const right = groupOf(groups, 'inside-right')
  // 框線上的膠囊有一半在節點內：內容往內留出這一半加間距，不和內容重疊
  const reserve = (group: TagGroupSize | undefined) => (group ? Math.max(0, group.height / 2 + TAG_GAP - chrome.y) : 0)
  const topReserve = reserve(groupOf(groups, 'border-top'))
  const bottomReserve = reserve(groupOf(groups, 'border-bottom'))

  const bandWidth = sidePart(left) + content.width + sidePart(right)
  const bandHeight = Math.max(content.height, left?.height ?? 0, right?.height ?? 0)
  const innerWidth = Math.max(width === undefined ? 0 : width - chrome.x * 2, bandWidth, top?.width ?? 0, bottom?.width ?? 0, note?.width ?? 0)
  const topPart = top ? top.height + TAG_GAP : 0
  // 節點內下方膠囊、備註框相對於內容上緣的位置；沒有內容（高度 0）時不留間隔
  const bottomOffset = bandHeight > 0 ? bandHeight + TAG_GAP : 0
  const noteOffset = bottomOffset + (bottom ? bottom.height + TAG_GAP : 0)
  const bodyHeight = note ? noteOffset + note.height : bottom ? bottomOffset + bottom.height : bandHeight
  const innerHeight = topReserve + topPart + bodyHeight + bottomReserve
  const size = { width: innerWidth + chrome.x * 2, height: innerHeight + chrome.y * 2 }

  const bandY = chrome.y + topReserve + topPart
  const middle = innerWidth - sidePart(left) - sidePart(right)
  const contentRect: Rect = {
    x: chrome.x + sidePart(left) + (middle - content.width) * ALIGN_RATIO[contentAlign],
    y: bandY + (bandHeight - content.height) / 2,
    width: content.width,
    height: content.height,
  }

  const rectOf = (group: TagGroupSize): Rect => {
    const { width: w, height: h, align } = group
    const at = (x: number, y: number): Rect => ({ x, y, width: w, height: h })
    switch (group.placement) {
      case 'inside-top':
        return at(aligned(align, chrome.x, innerWidth, w), chrome.y + topReserve)
      case 'inside-bottom':
        return at(aligned(align, chrome.x, innerWidth, w), bandY + bottomOffset)
      case 'inside-left':
        return at(chrome.x, aligned(align, bandY, bandHeight, h))
      case 'inside-right':
        return at(chrome.x + innerWidth - w, aligned(align, bandY, bandHeight, h))
      case 'outside-top':
        return at(aligned(align, 0, size.width, w), -TAG_GAP - h)
      case 'outside-bottom':
        return at(aligned(align, 0, size.width, w), size.height + TAG_GAP)
      case 'outside-left':
        return at(-TAG_GAP - w, aligned(align, 0, size.height, h))
      case 'outside-right':
        return at(size.width + TAG_GAP, aligned(align, 0, size.height, h))
      case 'border-top':
        return at(aligned(align, BORDER_TAG_INSET, size.width - BORDER_TAG_INSET * 2, w), -h / 2)
      case 'border-bottom':
        return at(aligned(align, BORDER_TAG_INSET, size.width - BORDER_TAG_INSET * 2, w), size.height - h / 2)
    }
  }

  const placed = groups.map((group) => ({ placement: group.placement, rect: rectOf(group) }))
  const noteRect: Rect | undefined = note && {
    x: chrome.x,
    y: bandY + noteOffset,
    width: innerWidth,
    height: note.height,
  }
  const margin: Margin = { top: 0, right: 0, bottom: 0, left: 0 }
  for (const { rect } of placed) {
    margin.top = Math.max(margin.top, -rect.y)
    margin.left = Math.max(margin.left, -rect.x)
    margin.bottom = Math.max(margin.bottom, rect.y + rect.height - size.height)
    margin.right = Math.max(margin.right, rect.x + rect.width - size.width)
  }
  return { size, content: contentRect, groups: placed, ...(noteRect && { note: noteRect }), margin }
}
