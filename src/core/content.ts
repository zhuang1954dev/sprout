import type { Segment } from './model'

export function textContent(text: string): Segment[] {
  return text ? [{ type: 'text', text }] : []
}

/** 合併相鄰文字、移除空文字 */
export function normalizeContent(content: Segment[]): Segment[] {
  const result: Segment[] = []
  for (const segment of content) {
    if (segment.type === 'text') {
      if (segment.text === '') continue
      const last = result[result.length - 1]
      if (last?.type === 'text') {
        result[result.length - 1] = { type: 'text', text: last.text + segment.text }
        continue
      }
    }
    result.push({ ...segment })
  }
  return result
}

function segmentEquals(a: Segment, b: Segment): boolean {
  switch (a.type) {
    case 'text':
      return b.type === 'text' && a.text === b.text
    case 'formula':
      return b.type === 'formula' && a.latex === b.latex && a.display === b.display
    case 'image':
      return b.type === 'image' && a.assetId === b.assetId && a.width === b.width && a.height === b.height
  }
}

export function contentEquals(a: Segment[], b: Segment[]): boolean {
  return a.length === b.length && a.every((segment, i) => segmentEquals(segment, b[i]))
}

/** 純文字表示：行內公式以 $latex$、區塊公式以 $$latex$$、圖片以 [圖片] 表示 */
export function plainText(content: Segment[]): string {
  return content
    .map((segment) => {
      switch (segment.type) {
        case 'text':
          return segment.text
        case 'formula':
          return segment.display ? `$$${segment.latex}$$` : `$${segment.latex}$`
        case 'image':
          return '[圖片]'
      }
    })
    .join('')
}

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null

export function isSegment(value: unknown): value is Segment {
  if (!isObject(value)) return false
  switch (value.type) {
    case 'text':
      return typeof value.text === 'string'
    case 'formula':
      return typeof value.latex === 'string' && (value.display === undefined || value.display === true)
    case 'image':
      return typeof value.assetId === 'string' && typeof value.width === 'number' && typeof value.height === 'number'
    default:
      return false
  }
}

/** 檔案中的備註欄位：沒有，或是格式正確的內容 */
export const isNoteField = (value: unknown): boolean =>
  value === undefined || (Array.isArray(value) && value.every(isSegment))

export const MIN_IMAGE_WIDTH = 40
export const MAX_IMAGE_WIDTH = 600

/** 第 n 張圖片（從 0 起算）在內容中的位置；沒有時為 -1 */
export function imageIndex(content: Segment[], n: number): number {
  let count = -1
  return content.findIndex((segment) => segment.type === 'image' && ++count === n)
}

/** 調整第 index 個片段（圖片）的寬度，高度維持比例；寬度限制在 40～600px；不是圖片時不變 */
export function resizeImage(content: Segment[], index: number, width: number): Segment[] {
  const image = content[index]
  if (image?.type !== 'image') return content
  const next = Math.round(Math.min(MAX_IMAGE_WIDTH, Math.max(MIN_IMAGE_WIDTH, width)))
  if (next === image.width) return content
  const copy = [...content]
  copy[index] = { ...image, width: next, height: Math.round((image.height * next) / image.width) }
  return copy
}

/** 移除第 index 個片段 */
export function removeSegment(content: Segment[], index: number): Segment[] {
  return content.filter((_, i) => i !== index)
}
