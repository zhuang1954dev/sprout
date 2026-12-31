import type { TagTypeStyle } from '../../core/model'
import type { StyledTag } from '../nodeAppearance'

export const PLACEHOLDER = '輸入或點選'
const INPUT_ID = 'tag-input'

/** 輸入框在節點上佔的位置：當成一個預設類型的標籤排列；名稱後的全形空白留出游標的寬度 */
export function inputTag(style: TagTypeStyle): StyledTag {
  return {
    tag: { id: INPUT_ID, name: `${PLACEHOLDER}　`, color: 'transparent', updatedAt: 0 },
    style: { ...style, shape: 'rounded', borderWidth: 1, borderStyle: 'solid', fill: false },
  }
}

export const isInputTag = ({ tag }: StyledTag) => tag.id === INPUT_ID

/** 焦點在輸入標籤名稱的輸入框 */
export const isTagInput = (target: EventTarget | null) => target instanceof Element && target.matches('[data-tag-input]')
