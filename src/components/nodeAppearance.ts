import type { CSSProperties } from 'react'
import type { Size } from '../core/layout'
import { isLightColor } from '../core/color'
import type { MindNode, NodeShape, NodeStyle, Segment, Tag, TagAlign, TagPlacement, TagTypeStyle } from '../core/model'
import type { TagFrame, TagGroupSize } from '../core/tagLayout'
import { isBlankLine } from '../core/noteLines'
import { arrangeTags, contentWrapWidth, TAG_GAP } from '../core/tagLayout'
import { parseNodeWidth } from '../core/nodeStyle'
import { contentToHtml } from './contentDom'
import { renderDraftFormula } from './formula'
import { layoutNoteLines } from './formulaHighlight'

export const FONT_FAMILY =
  '-apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang TC", "Microsoft JhengHei", sans-serif'
export const PADDING_X = 12
export const PADDING_Y = 6
/** 預設框線粗細（px） */
export const BORDER = 1
export const MIN_TEXT_WIDTH = 24

/** 節點的一個標籤與所屬類型的樣式 */
export interface StyledTag {
  tag: Tag
  style: TagTypeStyle
}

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
 * draftFormula 為正在輸入的公式，依還沒打完的樣子量測（見 renderDraftFormula）；
 * 有 wrapWidth 時寬度固定為它，文字超過時換行；表格縮不到這個寬度時（例如公式不能換行）加寬到包住表格
 */
export function measureContent(content: Segment[], fontSize: number, formatted = true, wrapWidth?: number, draftFormula?: string): Size {
  const key = `${fontSize}|${formatted}|${wrapWidth ?? ''}|${draftFormula === undefined ? '' : JSON.stringify(draftFormula)}|${JSON.stringify(content)}`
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
  if (draftFormula !== undefined) {
    for (const formula of probe.querySelectorAll<HTMLElement>('[data-latex]')) {
      if (formula.dataset.latex === draftFormula) formula.innerHTML = renderDraftFormula(draftFormula, formula.dataset.display !== undefined)
    }
  }
  if (!formatted && wrapWidth !== undefined) layoutNoteLines(probe)
  let fixedWidth = wrapWidth
  if (wrapWidth !== undefined) {
    const tables = [...probe.querySelectorAll('.mind-table, .mind-code')].map((table) => Math.ceil(table.getBoundingClientRect().width))
    fixedWidth = Math.max(wrapWidth, ...tables)
    if (fixedWidth > wrapWidth) probe.style.width = `${fixedWidth}px`
  }
  const rect = probe.getBoundingClientRect()
  const size = {
    width: fixedWidth ?? Math.max(Math.ceil(rect.width), MIN_TEXT_WIDTH),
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

/** 標籤膠囊的行內樣式（節點與量測共用）：位置、形狀、框線、填色、字級依類型；形狀「跟節點相同」用 nodeShape */
export function tagChipStyle(color: string, style: TagTypeStyle, nodeShape: NodeShape): Record<string, string> {
  const shape = style.shape === 'node' ? nodeShape : style.shape
  const lineHeight = Math.round(style.fontSize * 1.5)
  const paddingX = Math.round(style.fontSize / 2) * (shape === 'ellipse' ? 2 : 1)
  const css: Record<string, string> = {
    display: 'inline-block',
    boxSizing: 'border-box',
    whiteSpace: 'nowrap',
    fontSize: `${style.fontSize}px`,
    lineHeight: `${lineHeight}px`,
    padding: `0 ${paddingX}px`,
    borderRadius: shape === 'rounded' ? '9999px' : shape === 'ellipse' ? '50%' : '0',
    background: style.fill && shape !== 'underline' ? color : 'transparent',
    color: style.fill && shape !== 'underline' ? (isLightColor(color) ? '#1a202c' : '#ffffff') : color,
  }
  const width = shape === 'underline' ? Math.max(style.borderWidth, 1) : style.borderWidth
  if (width > 0) {
    const side = shape === 'underline' ? 'borderBottom' : 'border'
    css[side] = `${width}px ${style.borderStyle} ${color}`
  }
  return css
}

/** 同一位置的膠囊群組：上下方橫排、左右邊直排，膠囊間距 4px */
export function tagGroupStyle(placement: TagPlacement): Record<string, string> {
  const column = placement.endsWith('left') || placement.endsWith('right')
  return {
    display: 'flex',
    flexDirection: column ? 'column' : 'row',
    alignItems: column ? (placement.endsWith('left') ? 'flex-end' : 'flex-start') : 'center',
    gap: `${TAG_GAP}px`,
    whiteSpace: 'nowrap',
  }
}

/** 節點的標籤依位置分組（依加入順序）；群組的對齊用第一個膠囊所屬類型的對齊 */
export function groupTags(tags: readonly StyledTag[]): { placement: TagPlacement; align: TagAlign; tags: StyledTag[] }[] {
  const groups = new Map<TagPlacement, { placement: TagPlacement; align: TagAlign; tags: StyledTag[] }>()
  for (const item of tags) {
    const { placement, align } = item.style
    const group = groups.get(placement)
    if (group) group.tags.push(item)
    else groups.set(placement, { placement, align, tags: [item] })
  }
  return [...groups.values()]
}

const tagCache = new Map<string, Size>()
let tagProbe: HTMLDivElement | null = null

/** 一個膠囊群組的大小 */
function measureTagGroup(placement: TagPlacement, tags: readonly StyledTag[], nodeShape: NodeShape): Size {
  const key = JSON.stringify([placement, nodeShape, tags.map(({ tag, style }) => [tag.name, style])])
  const cached = tagCache.get(key)
  if (cached) return cached
  if (!tagProbe) {
    tagProbe = document.createElement('div')
    tagProbe.style.cssText = `position:absolute;left:-10000px;top:0;visibility:hidden;font-family:${FONT_FAMILY}`
    document.body.appendChild(tagProbe)
  }
  const group = document.createElement('div')
  Object.assign(group.style, tagGroupStyle(placement), { display: 'inline-flex' })
  for (const { tag, style } of tags) {
    const chip = document.createElement('span')
    Object.assign(chip.style, tagChipStyle(tag.color, style, nodeShape))
    chip.textContent = tag.name
    group.append(chip)
  }
  tagProbe.replaceChildren(group)
  const rect = group.getBoundingClientRect()
  const size = { width: Math.ceil(rect.width), height: Math.ceil(rect.height) }
  tagCache.set(key, size)
  return size
}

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

/** 備註框外觀的 class（不含位置）：沒有設定的項目用預設外觀（淺灰底、圓角、灰字）；wrap 時文字超過框寬自動換行 */
export function noteBoxClass(style: NodeStyle, wrap = false): string {
  const shape = style.shape ?? 'rounded'
  const underline = shape === 'underline'
  const border = underline ? 'border-x-0 border-t-0 border-b border-solid border-muted bg-transparent' : 'border border-line bg-tile'
  const radius = shape === 'rounded' ? 'rounded-md' : shape === 'ellipse' ? 'rounded-ellipse' : 'rounded-none'
  return `box-border ${wrap ? 'whitespace-pre-wrap' : 'whitespace-pre'} text-muted ${border} ${radius}`
}

/** 備註框的行內樣式（不含位置） */
export function noteBoxStyle(style: NodeStyle): CSSProperties {
  const fontSize = style.fontSize ?? NOTE_FONT_SIZE
  const padding = notePaddingOf(style)
  return {
    padding: `${padding.y}px ${padding.x}px`,
    fontSize,
    lineHeight: `${lineHeightOf(fontSize)}px`,
    textAlign: style.align ?? 'left',
    background: style.background,
    color: style.color,
    ...styleBorder(style),
  }
}

/** 畫布上備註框的大小（含框線） */
export function measureNoteBox(note: Segment[], style: NodeStyle = {}, draftFormula?: string): Size {
  const size = measureContent(note, style.fontSize ?? NOTE_FONT_SIZE, true, undefined, draftFormula)
  const padding = notePaddingOf(style)
  const border = style.borderWidth ?? BORDER
  return { width: size.width + (padding.x + border) * 2, height: size.height + (padding.y + border) * 2 }
}

/**
 * 節點與標籤膠囊的排列；編輯器量測原始文字時 formatted 為 false；
 * tags 為節點的標籤與類型樣式，依類型位置放在內容的上下左右、節點外或框線上；
 * note 為展開的備註框大小，放在節點內、內容與節點內下方膠囊的下方
 */
export function nodeFrame(node: MindNode, tags: readonly StyledTag[] = [], content: Segment[] = node.content, formatted = true, note?: Size, draftFormula?: string): TagFrame {
  const padding = paddingOf(node)
  const border = borderWidthOf(node)
  const chrome = { x: padding.x + border, y: padding.y + border }
  const shape = node.style.shape ?? 'rounded'
  const groups: TagGroupSize[] = groupTags(tags).map((group) => ({
    placement: group.placement,
    align: group.align,
    ...measureTagGroup(group.placement, group.tags, shape),
  }))
  const width = parseNodeWidth(node.width)
  const wrap = width === undefined ? undefined : Math.max(contentWrapWidth(width, chrome.x, groups), MIN_TEXT_WIDTH)
  // 節點沒有文字、只有展開的備註時，不留文字的位置
  const size = note && isBlankLine(content) ? { width: 0, height: 0 } : measureContent(content, fontSizeOf(node), formatted, wrap, draftFormula)
  return arrangeTags(size, chrome, groups, width, note, node.style.align)
}

/** 節點內距：讓內容剛好落在 frame 的內容區 */
export function framePadding(node: MindNode, frame: TagFrame): string {
  const border = borderWidthOf(node)
  const side = (node.style.shape ?? 'rounded') === 'underline' ? 0 : border
  const { content, size } = frame
  const top = content.y - side
  const left = content.x - side
  const right = size.width - content.x - content.width - side
  const bottom = size.height - content.y - content.height - border
  return `${top}px ${right}px ${bottom}px ${left}px`
}
