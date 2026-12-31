import type { MindNode } from '../core/model'
import type { ReactNode } from 'react'
import type { TagFrame } from '../core/tagLayout'
import type { StyledTag } from './nodeAppearance'
import { isInputTag } from './tags/inputTag'
import { borderWidthOf, groupTags, tagChipStyle, tagGroupStyle } from './nodeAppearance'

interface Props {
  node: MindNode
  tags: readonly StyledTag[]
  frame: TagFrame
  /** 貼標籤時的輸入框，放在 inputTag 的位置 */
  input?: ReactNode
}

/** 節點的標籤膠囊：依類型位置放在節點內、節點外或框線上（frame 為 nodeFrame 的排列結果） */
export function TagChips({ node, tags, frame, input }: Props) {
  if (tags.length === 0) return null
  const shape = node.style.shape ?? 'rounded'
  // 絕對定位以框線內緣為原點；「底線」形狀只有下框線
  const border = shape === 'underline' ? 0 : borderWidthOf(node)
  return groupTags(tags).map((group) => {
    const rect = frame.groups.find((item) => item.placement === group.placement)!.rect
    return (
      <span
        key={group.placement}
        className="mind-tags absolute"
        style={{ ...tagGroupStyle(group.placement), left: rect.x - border, top: rect.y - border, width: rect.width, height: rect.height }}
      >
        {group.tags.map((item) => {
          const chip = tagChipStyle(item.tag.color, item.style, shape)
          return isInputTag(item) ? (
            <span key={item.tag.id} className="relative" style={chip}>
              {item.tag.name}
              {input}
            </span>
          ) : (
            <span key={item.tag.id} style={chip}>
              {item.tag.name}
            </span>
          )
        })}
      </span>
    )
  })
}
