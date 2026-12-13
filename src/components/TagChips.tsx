import type { MindNode } from '../core/model'
import type { TagFrame } from '../core/tagLayout'
import type { StyledTag } from './nodeAppearance'
import { borderWidthOf, groupTags, tagChipStyle, tagGroupStyle } from './nodeAppearance'

/** 節點的標籤膠囊：依類型位置放在節點內、節點外或框線上（frame 為 nodeFrame 的排列結果） */
export function TagChips({ node, tags, frame }: { node: MindNode; tags: readonly StyledTag[]; frame: TagFrame }) {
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
        {group.tags.map(({ tag, style }) => (
          <span key={tag.id} style={tagChipStyle(tag.color, style, shape)}>
            {tag.name}
          </span>
        ))}
      </span>
    )
  })
}
