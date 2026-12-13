import { isColor } from './color'
import type { BorderStyle, BorderWidth, NodeShape, NodeStyle } from './model'

const SHAPES: readonly NodeShape[] = ['rounded', 'rect', 'ellipse', 'underline']
export const BORDER_WIDTHS: readonly BorderWidth[] = [0, 1, 2, 3]
export const BORDER_STYLES: readonly BorderStyle[] = ['solid', 'dashed', 'dotted']
export const FONT_SIZES: readonly number[] = [12, 14, 16, 20, 24]

/** 只保留合法的樣式欄位；不合法的欄位捨棄（回到預設樣式） */
export function sanitizeStyle(value: unknown): NodeStyle {
  if (typeof value !== 'object' || value === null) return {}
  const raw = value as Record<string, unknown>
  const style: NodeStyle = {}
  if (isColor(raw.background)) style.background = raw.background
  if (isColor(raw.color)) style.color = raw.color
  if (FONT_SIZES.includes(raw.fontSize as number)) style.fontSize = raw.fontSize as number
  if (SHAPES.includes(raw.shape as NodeShape)) style.shape = raw.shape as NodeShape
  if (isColor(raw.borderColor)) style.borderColor = raw.borderColor
  if (BORDER_WIDTHS.includes(raw.borderWidth as BorderWidth)) style.borderWidth = raw.borderWidth as BorderWidth
  if (BORDER_STYLES.includes(raw.borderStyle as BorderStyle)) style.borderStyle = raw.borderStyle as BorderStyle
  return style
}

/** 備註樣式：整理後沒有任何欄位時為 undefined（全部沿用類型樣式） */
export function parseNoteStyle(value: unknown): NodeStyle | undefined {
  const style = sanitizeStyle(value)
  return Object.keys(style).length > 0 ? style : undefined
}

/** 套用樣式修改：值為 undefined 的欄位移除（回到預設）；沒有變化時回傳原物件 */
export function mergeStyle(style: NodeStyle, patch: Partial<NodeStyle>): NodeStyle {
  const next: Record<string, unknown> = { ...style }
  let changed = false
  for (const [key, value] of Object.entries(patch)) {
    if (next[key] === value) continue
    changed = true
    if (value === undefined) delete next[key]
    else next[key] = value
  }
  return changed ? (next as NodeStyle) : style
}
