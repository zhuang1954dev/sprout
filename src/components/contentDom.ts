import { normalizeContent } from '../core/content'
import { parseInline, parseTextStyle, textStyleSpans } from '../core/inlineMarks'
import type { Segment } from '../core/model'
import { renderFormula } from './formula'

export const ZERO_WIDTH_SPACE = '​'

function escapeHtml(text: string): string {
  return text.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)
}

/** 結尾是換行時需要補一個零寬字元，最後一行才有高度 */
export function needsTrailingFiller(content: Segment[]): boolean {
  const last = content[content.length - 1]
  return last?.type === 'text' && last.text.endsWith('\n')
}

const MARK_TAGS = { bold: 'strong', italic: 'em', strike: 's', code: 'code class="rounded-xs bg-code px-0.5 font-mono text-[0.92em]"' } as const

/** 文字中的行內 Markdown 轉為顯示用 HTML；每段文字標上在原始文字中的起點（data-raw） */
export function inlineHtml(text: string): string {
  return parseInline(text)
    .map((leaf) => {
      let html = `<span data-raw="${leaf.start}">${escapeHtml(leaf.text)}</span>`
      for (const mark of [...leaf.marks].reverse()) {
        const tag = MARK_TAGS[mark]
        html = `<${tag}>${html}</${tag.split(' ')[0]}>`
      }
      if (leaf.style) {
        const css = [leaf.style.color && `color:${leaf.style.color}`, leaf.style.fontSize && `font-size:${leaf.style.fontSize}px`].filter(Boolean).join(';')
        html = `<span style="${escapeHtml(css)}">${html}</span>`
      }
      if (leaf.link) html = `<span class="mind-link cursor-pointer underline" data-href="${escapeHtml(leaf.link)}">${html}</span>`
      return html
    })
    .join('')
}

/** 原始文字，但文字樣式標籤不顯示、標籤內的文字套用樣式（量測編輯中的節點，和編輯器的顯示相同） */
function rawStyledHtml(text: string): string {
  const cuts: { at: number; skip: number; html: string }[] = []
  for (const { open, close, raw } of textStyleSpans(text)) {
    const style = parseTextStyle(raw)
    const css = [style.color && `color:${style.color}`, style.fontSize && `font-size:${style.fontSize}px`].filter(Boolean).join(';')
    cuts.push({ at: open[0], skip: open[1] - open[0], html: `<span style="${escapeHtml(css)}">` }, { at: close[0], skip: close[1] - close[0], html: '</span>' })
  }
  cuts.sort((a, b) => a.at - b.at)
  let html = ''
  let from = 0
  for (const { at, skip, html: tag } of cuts) {
    html += escapeHtml(text.slice(from, at)) + tag
    from = at + skip
  }
  return html + escapeHtml(text.slice(from))
}

/**
 * 內容轉 HTML（量測與編輯器使用）；公式與圖片為不可編輯的區塊。
 * formatted 時文字依行內 Markdown 顯示（與節點顯示相同），否則為原始文字（編輯器）；
 * hideStyleTags 時原始文字中的文字樣式標籤不顯示（量測編輯中的節點）
 */
export function contentToHtml(content: Segment[], { filler = false, formatted = false, hideStyleTags = false } = {}): string {
  const html = content
    .map((segment) => {
      switch (segment.type) {
        case 'text':
          if (formatted) return `<span class="mind-text">${inlineHtml(segment.text)}</span>`
          return hideStyleTags ? rawStyledHtml(segment.text) : escapeHtml(segment.text)
        case 'formula':
          return `<span class="inline-block leading-[normal] whitespace-nowrap" contenteditable="false" data-latex="${escapeHtml(segment.latex)}">${renderFormula(segment.latex)}</span>`
        case 'image': {
          const width = Number(segment.width)
          const height = Number(segment.height)
          return `<span class="mind-image inline-block align-middle [&>img]:pointer-events-none [&>img]:block [&>img]:h-full [&>img]:w-full" contenteditable="false" data-asset-id="${escapeHtml(segment.assetId)}" data-width="${width}" data-height="${height}" style="width:${width}px;height:${height}px"></span>`
        }
      }
    })
    .join('')
  return filler && needsTrailingFiller(content) ? html + ZERO_WIDTH_SPACE : html
}

/** 從編輯器 DOM 讀回內容 */
export function contentFromDom(root: Node, { editor = false } = {}): Segment[] {
  const segments: Segment[] = []
  // 編輯器結尾的單一 \n 不顯示成一行，是瀏覽器補的佔位
  let placeholder: Node | null = editor ? root.lastChild : null
  while (placeholder?.lastChild) placeholder = placeholder.lastChild
  const pushText = (text: string) => {
    const clean = text.replaceAll(ZERO_WIDTH_SPACE, '')
    if (clean) segments.push({ type: 'text', text: clean })
  }
  const walk = (node: Node) => {
    if (node.nodeType === Node.TEXT_NODE) {
      const text = node.textContent ?? ''
      pushText(node === placeholder && text.endsWith('\n') ? text.slice(0, -1) : text)
      return
    }
    if (!(node instanceof HTMLElement)) return
    const { latex, assetId, width, height } = node.dataset
    if (latex !== undefined) {
      segments.push({ type: 'formula', latex })
      return
    }
    if (assetId !== undefined) {
      segments.push({ type: 'image', assetId, width: Number(width), height: Number(height) })
      return
    }
    if (node.tagName === 'BR') {
      // 最後一個 <br> 是瀏覽器為了顯示空行補上的佔位元素
      if (node !== root.lastChild) pushText('\n')
      return
    }
    if ((node.tagName === 'DIV' || node.tagName === 'P') && segments.length > 0) pushText('\n')
    node.childNodes.forEach(walk)
  }
  root.childNodes.forEach(walk)
  return normalizeContent(segments)
}

/** 節點內容中的位置：第 segment 個片段的第 offset 個字；公式／圖片 offset 0 為前、1 為後 */
export interface ContentPos {
  segment: number
  offset: number
}

function rangeFromPoint(x: number, y: number): Range | null {
  if (document.caretRangeFromPoint) return document.caretRangeFromPoint(x, y)
  const position = document.caretPositionFromPoint?.(x, y)
  if (!position) return null
  const range = document.createRange()
  range.setStart(position.offsetNode, position.offset)
  return range
}

/** 格式化文字（.mind-text）中的位置換算回原始文字位置 */
function rawOffsetIn(span: Element, container: Node, offset: number): number {
  if (container instanceof Text) {
    const leaf = container.parentElement?.closest<HTMLElement>('[data-raw]')
    return leaf ? Number(leaf.dataset.raw) + offset : 0
  }
  // 位置落在元素之間：取位置之前最後一段文字的結尾
  const point = document.createRange()
  point.setStart(container, offset)
  const before = [...span.querySelectorAll<HTMLElement>('[data-raw]')].filter((leaf) => point.comparePoint(leaf, 0) < 0)
  const last = before[before.length - 1]
  return last ? Number(last.dataset.raw) + (last.textContent ?? '').length : 0
}

/** 點擊位置對應到節點內容（NodeContent 每個片段是節點的一個子元素；文字以 .mind-text 包住） */
export function contentPosAt(el: HTMLElement, x: number, y: number): ContentPos | null {
  const range = rangeFromPoint(x, y)
  if (!range || !el.contains(range.startContainer)) return null
  const children = Array.from(el.childNodes)
  if (range.startContainer === el) return { segment: range.startOffset, offset: 0 }
  let child: Node = range.startContainer
  while (child.parentNode !== el) child = child.parentNode!
  const segment = children.indexOf(child as ChildNode)
  if (child instanceof Text) return { segment, offset: range.startOffset }
  if (child instanceof Element && child.classList.contains('mind-text')) {
    return { segment, offset: rawOffsetIn(child, range.startContainer, range.startOffset) }
  }
  const rect = (child as Element).getBoundingClientRect()
  return { segment, offset: x > rect.left + rect.width / 2 ? 1 : 0 }
}

/** 編輯器中第 units 個位置（每字、每張圖片、每個換行算 1；零寬字元不算） */
export function rangeAtUnits(root: HTMLElement, units: number): Range {
  const range = document.createRange()
  let remaining = units
  const walk = (node: Node): boolean => {
    if (node instanceof Text) {
      for (let i = 0; i < node.data.length; i++) {
        if (node.data[i] === ZERO_WIDTH_SPACE) continue
        if (remaining === 0) {
          range.setStart(node, i)
          return true
        }
        remaining--
      }
      if (remaining === 0) {
        range.setStart(node, node.data.length)
        return true
      }
      return false
    }
    if (!(node instanceof HTMLElement)) return false
    if (node.dataset.styleTag !== undefined) {
      // 編輯中隱藏的文字樣式標籤：位置不落在標籤裡，標籤結尾的位置交給下一個節點（標籤內文字的開頭）
      if (remaining === 0) {
        range.setStartBefore(node)
        return true
      }
      const length = (node.textContent ?? '').length
      if (remaining < length) return Array.from(node.childNodes).some(walk)
      remaining -= length
      return false
    }
    if (node.dataset.assetId !== undefined || node.tagName === 'BR') {
      if (remaining === 0) {
        range.setStartBefore(node)
        return true
      }
      remaining--
      return false
    }
    return Array.from(node.childNodes).some(walk)
  }
  if (!Array.from(root.childNodes).some(walk)) {
    range.selectNodeContents(root)
    range.collapse(false)
  }
  range.collapse(true)
  return range
}
