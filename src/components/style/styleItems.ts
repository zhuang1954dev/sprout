import type { IconName } from '../Icon'

/** 節點與備註共用的樣式項目 */
export type StyleItem = 'color' | 'fontSize' | 'align' | 'background' | 'borderColor' | 'borderWidth' | 'borderStyle' | 'shape'

export type StyleGroup = 'text' | 'background' | 'border' | 'shape'

/** 樣式面板的分組與各組項目，依面板中的順序 */
export const STYLE_GROUPS: { group: StyleGroup; label: string; icon: IconName; items: StyleItem[] }[] = [
  { group: 'text', label: '文字', icon: 'styleText', items: ['color', 'fontSize', 'align'] },
  { group: 'background', label: '背景', icon: 'styleBackground', items: ['background'] },
  { group: 'border', label: '框線', icon: 'styleBorder', items: ['borderColor', 'borderWidth', 'borderStyle'] },
  { group: 'shape', label: '形狀', icon: 'styleShape', items: ['shape'] },
]

/** 編輯面板常駐在編輯區上方的項目（電腦） */
export const TEXT_STYLE_ITEMS: StyleItem[] = ['color', 'fontSize']
