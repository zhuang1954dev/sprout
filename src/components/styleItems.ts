/** 樣式欄位的項目，依面板中的順序 */
export const STYLE_ITEMS = ['color', 'fontSize', 'align', 'background', 'borderColor', 'borderWidth', 'borderStyle', 'shape'] as const
export type StyleItem = (typeof STYLE_ITEMS)[number]

/** 編輯面板常駐在編輯區上方的項目（桌面） */
export const TEXT_STYLE_ITEMS: StyleItem[] = ['color', 'fontSize']
