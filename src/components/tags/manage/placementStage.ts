import type { CSSProperties } from 'react'
import type { TagAlign, TagPlacement } from '../../../core/model'

/** 範例節點的大小 */
export const SAMPLE_NODE = { width: 210, height: 112 }
/** 靠左／靠右、靠上／靠下時離範例節點邊緣的距離 */
const EDGE = 8

/** 可以點選的位置：名稱與相對於範例節點中心的距離 */
export const PLACEMENT_SLOTS: readonly { placement: TagPlacement; label: string; x: number; y: number }[] = [
  { placement: 'outside-top', label: '節點外上方', x: 0, y: -76 },
  { placement: 'border-top', label: '上框線', x: 0, y: -56 },
  { placement: 'inside-top', label: '節點內上方', x: 0, y: -36 },
  { placement: 'inside-bottom', label: '節點內下方', x: 0, y: 36 },
  { placement: 'border-bottom', label: '下框線', x: 0, y: 56 },
  { placement: 'outside-bottom', label: '節點外下方', x: 0, y: 76 },
  { placement: 'inside-left', label: '節點內左邊', x: -72, y: 0 },
  { placement: 'inside-right', label: '節點內右邊', x: 72, y: 0 },
  { placement: 'outside-left', label: '節點外左邊', x: -138, y: 0 },
  { placement: 'outside-right', label: '節點外右邊', x: 138, y: 0 },
]

/** 左右邊的標籤直排，對齊方向為上下 */
export const isSide = (placement: TagPlacement) => placement.endsWith('left') || placement.endsWith('right')

/** 目前的標籤在範例節點上的位置，依對齊靠向節點的一邊 */
export function sampleTagPosition(placement: TagPlacement, align: TagAlign): CSSProperties {
  const slot = PLACEMENT_SLOTS.find((item) => item.placement === placement)!
  const side = isSide(placement)
  const half = (side ? SAMPLE_NODE.height : SAMPLE_NODE.width) / 2 - EDGE
  const offset = align === 'start' ? -half : align === 'end' ? half : 0
  const shift = align === 'start' ? '0' : align === 'end' ? '-100%' : '-50%'
  const x = side ? slot.x : offset
  const y = side ? offset : slot.y
  return {
    left: `calc(50% + ${x}px)`,
    top: `calc(50% + ${y}px)`,
    transform: side ? `translate(-50%, ${shift})` : `translate(${shift}, -50%)`,
  }
}
