import type { CSSProperties } from 'react'
import type { Size } from '../core/layout'
import type { MindNode, NodeStyle, Segment } from '../core/model'
import { parseNodeWidth } from '../core/nodeStyle'
import { contentToHtml } from './contentDom'

export const FONT_FAMILY =
  '-apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang TC", "Microsoft JhengHei", sans-serif'
export const PADDING_X = 12
export const PADDING_Y = 6
/** 預設框線粗細（px） */
export const BORDER = 1
export const MIN_TEXT_WIDTH = 24

export function fontSizeOf(node: MindNode): number {
  return node.style.fontSize ?? (node.parentId === null ? 20 : 14)
}

export function paddingOf(node: MindNode): { x: number; y: number } {
  return shapePadding(node.style, PADDING_X, PADDING_Y)
}

/** 橢圓形狀加大內距，讓文字不碰到邊 */
function shapePadding(style: NodeStyle, x: number, y: number): { x: number; y: number } {
  return style.shape === 'ellipse' ? { x: x * 2, y: y + 4 } : { x, y }
}

export function borderWidthOf(node: MindNode): number {
  return node.style.borderWidth ?? BORDER
}

/** 框線的行內樣式：只輸出使用者設定過的欄位；「底線」形狀只套用在底線 */
export function borderOf(node: MindNode): CSSProperties {
  return styleBorder(node.style)
}

function styleBorder(style: NodeStyle): CSSProperties {
  const { borderColor, borderWidth, borderStyle, shape } = style
  const side = shape === 'underline' ? 'borderBottom' : 'border'
  const css: Record<string, string> = {}
  if (borderColor !== undefined) css[`${side}Color`] = borderColor
  if (borderWidth !== undefined) css[`${side}Width`] = `${borderWidth}px`
  if (borderStyle !== undefined) css[`${side}Style`] = borderStyle
  return css
}

export function lineHeightOf(fontSize: number): number {
  return Math.round(fontSize * 1.4)
}

const cache = new Map<string, Size>()
let probe: HTMLDivElement | null = null

/**
 * 以隱藏元素實際排版量測內容大小（不含留白），結果快取；formatted 時依行內 Markdown 顯示量測；
 * 有 wrapWidth 時寬度固定為它，文字超過時換行
 */
export function measureContent(content: Segment[], fontSize: number, formatted = true, wrapWidth?: number): Size {
  const key = `${fontSize}|${formatted}|${wrapWidth ?? ''}|${JSON.stringify(content)}`
  const cached = cache.get(key)
  if (cached) return cached
  if (!probe) {
    probe = document.createElement('div')
    probe.className = 'mind-content-probe'
    probe.style.cssText = `position:absolute;left:-10000px;top:0;visibility:hidden;display:inline-block;white-space:pre;font-family:${FONT_FAMILY}`
    document.body.appendChild(probe)
  }
  probe.style.width = wrapWidth === undefined ? '' : `${wrapWidth}px`
  probe.style.whiteSpace = wrapWidth === undefined ? 'pre' : 'pre-wrap'
  probe.style.overflowWrap = wrapWidth === undefined ? '' : 'anywhere'
  probe.style.fontSize = `${fontSize}px`
  probe.style.lineHeight = `${lineHeightOf(fontSize)}px`
  probe.innerHTML = contentToHtml(content, { filler: true, formatted })
  const rect = probe.getBoundingClientRect()
  const size = {
    width: wrapWidth ?? Math.max(Math.ceil(rect.width), MIN_TEXT_WIDTH),
    height: Math.max(Math.ceil(rect.height), lineHeightOf(fontSize)),
  }
  cache.set(key, size)
  return size
}

/** 字型載入後量測結果會改變 */
export function clearMeasureCache() {
  cache.clear()
  tagCache.clear()
}

/** 標籤膠囊列與膠囊的樣式（節點與量測共用） */
export const TAG_ROW_CLASS = 'mind-tags mt-1 flex justify-center gap-1 whitespace-nowrap'
export const TAG_CHIP_CLASS = 'rounded-full px-1.5 text-12 leading-4.5'

const tagCache = new Map<string, Size>()
let tagProbe: HTMLDivElement | null = null

/** 標籤膠囊列的大小（含與內容之間的間距）；沒有標籤時為 0 */
export function measureTags(names: readonly string[]): Size {
  if (names.length === 0) return { width: 0, height: 0 }
  const key = JSON.stringify(names)
  const cached = tagCache.get(key)
  if (cached) return cached
  if (!tagProbe) {
    tagProbe = document.createElement('div')
    tagProbe.style.cssText = `position:absolute;left:-10000px;top:0;visibility:hidden;display:inline-block;font-family:${FONT_FAMILY}`
    document.body.appendChild(tagProbe)
  }
  tagProbe.className = ''
  const row = document.createElement('div')
  row.className = TAG_ROW_CLASS
  row.style.display = 'inline-flex'
  for (const name of names) {
    const chip = document.createElement('span')
    chip.className = TAG_CHIP_CLASS
    chip.textContent = name
    row.append(chip)
  }
  tagProbe.replaceChildren(row)
  const rect = row.getBoundingClientRect()
  const marginTop = parseFloat(getComputedStyle(row).marginTop) || 0
  const size = { width: Math.ceil(rect.width), height: Math.ceil(rect.height + marginTop) }
  tagCache.set(key, size)
  return size
}

/** 節點大小；編輯器量測原始文字時 formatted 為 false；tagNames 為節點標籤（顯示在內容下方） */
/** 畫布上備註框的字體大小與內距（px），對應備註框的 text-12、px-2、py-1 */
export const NOTE_FONT_SIZE = 12
export const NOTE_PADDING_X = 8
export const NOTE_PADDING_Y = 4

/** 顏色選項「自訂」第一次打開時的起始顏色 */
export interface StyleFallbacks {
  background: string
  color: string
  borderColor: string
}

/** 備註框預設外觀的顏色（淺灰底、灰字、灰框） */
export const NOTE_STYLE_FALLBACKS: StyleFallbacks = { background: '#f5f4f0', color: '#5f5d58', borderColor: '#dedcd6' }

/** 備註框的內距（依形狀） */
export function notePaddingOf(style: NodeStyle): { x: number; y: number } {
  return shapePadding(style, NOTE_PADDING_X, NOTE_PADDING_Y)
}

/** 備註框外觀的 class（不含位置）：沒有設定的項目用預設外觀（淺灰底、圓角、灰字） */
export function noteBoxClass(style: NodeStyle): string {
  const shape = style.shape ?? 'rounded'
  const underline = shape === 'underline'
  const border = underline ? 'border-x-0 border-t-0 border-b border-solid border-muted bg-transparent' : 'border border-line bg-tile'
  const radius = shape === 'rounded' ? 'rounded-md' : shape === 'ellipse' ? 'rounded-ellipse' : 'rounded-none'
  return `box-border text-left whitespace-pre text-muted ${border} ${radius}`
}

/** 備註框的行內樣式（不含位置） */
export function noteBoxStyle(style: NodeStyle): CSSProperties {
  const fontSize = style.fontSize ?? NOTE_FONT_SIZE
  const padding = notePaddingOf(style)
  return {
    padding: `${padding.y}px ${padding.x}px`,
    fontSize,
    lineHeight: `${lineHeightOf(fontSize)}px`,
    background: style.background,
    color: style.color,
    ...styleBorder(style),
  }
}

/** 畫布上備註框的大小（含框線） */
export function measureNoteBox(note: Segment[], style: NodeStyle = {}): Size {
  const size = measureContent(note, style.fontSize ?? NOTE_FONT_SIZE)
  const padding = notePaddingOf(style)
  const border = style.borderWidth ?? BORDER
  return { width: size.width + (padding.x + border) * 2, height: size.height + (padding.y + border) * 2 }
}

export function measureNode(node: MindNode, content: Segment[] = node.content, formatted = true, tagNames: readonly string[] = []): Size {
  const padding = paddingOf(node)
  const border = borderWidthOf(node)
  const chrome = (padding.x + border) * 2
  const width = parseNodeWidth(node.width)
  const size = measureContent(content, fontSizeOf(node), formatted, width === undefined ? undefined : Math.max(width - chrome, MIN_TEXT_WIDTH))
  const tags = measureTags(tagNames)
  return {
    width: Math.max(size.width, tags.width) + chrome,
    height: size.height + tags.height + (padding.y + border) * 2,
  }
}
