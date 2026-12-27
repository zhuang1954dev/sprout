import { parseInline as parseMarkdownInline } from '../modules/markdown'
import type { Inline, MarkdownOptions } from '../modules/markdown'

export type Mark = 'bold' | 'italic' | 'strike' | 'code'

/** 顯示用的一段文字：start 為第一個字在原始文字中的位置，其後各字依序對應 */
export interface InlineLeaf {
  text: string
  start: number
  marks: Mark[]
  link?: string
}

export const SAFE_LINK = /^(https?:\/\/|mailto:|canvas:)\S+$/

/** 節點文字的行內語法：圖片與公式在節點中是獨立片段，不在文字中解析；不安全的網址保留為文字 */
const INLINE_OPTIONS: MarkdownOptions = { image: false, strikethrough: true, isLink: (target) => SAFE_LINK.test(target) }

/** 一組行內格式記號：開頭與結尾記號在原始文字中的範圍 */
export interface MarkPair {
  mark: Mark
  open: [number, number]
  close: [number, number]
}

interface Result {
  leaves: InlineLeaf[]
  markers: [number, number][]
  pairs: MarkPair[]
}

const PAIRED = {
  bold: { mark: 'bold', length: 2 },
  italic: { mark: 'italic', length: 1 },
  strikethrough: { mark: 'strike', length: 2 },
  code: { mark: 'code', length: 1 },
} as const

/** 模組的行內片段轉為顯示文字、記號範圍與記號配對；nodes 涵蓋原始文字從 from 開始的一段 */
function collect(nodes: Inline[], from: number, marks: Mark[], link: string | undefined, result: Result) {
  const leaf = (text: string, start: number, leafMarks: Mark[]) =>
    result.leaves.push({ text, start, marks: leafMarks, ...(link ? { link } : {}) })
  let last = from
  for (const node of nodes) {
    const { start, end } = node
    // 片段之間沒有涵蓋到的是跳脫用的 \
    if (start > last) result.markers.push([last, start])
    last = end
    if (node.type === 'text') leaf(node.text, start, marks)
    else if (node.type === 'link') {
      const labelEnd = node.children.at(-1)!.end
      result.markers.push([start, start + 1], [labelEnd, end])
      collect(node.children, start + 1, marks, node.url, result)
    } else if (node.type !== 'image' && node.type !== 'formula') {
      const { mark, length } = PAIRED[node.type]
      const open: [number, number] = [start, start + length]
      const close: [number, number] = [end - length, end]
      result.markers.push(open, close)
      result.pairs.push({ mark, open, close })
      if (node.type === 'code') leaf(node.text, open[1], [...marks, mark])
      else collect(node.children, open[1], [...marks, mark], link, result)
    }
  }
}

function parse(text: string): Result {
  const result: Result = { leaves: [], markers: [], pairs: [] }
  collect(parseMarkdownInline(text, INLINE_OPTIONS).inline, 0, [], undefined, result)
  return result
}

/**
 * 解析行內 Markdown：**粗體**、*斜體*、~~刪除線~~、`程式碼`、[文字](網址)；
 * 記號不跨行，網址只接受 http、https、mailto、canvas，\ 跳脫記號字元
 */
export function parseInline(text: string): InlineLeaf[] {
  return parse(text).leaves
}

/** 原始文字中記號字元的範圍（編輯時加淺色標示） */
export function inlineMarkers(text: string): [number, number][] {
  return parse(text).markers.sort((a, b) => a[0] - b[0])
}

/** 文字中的行內格式記號配對（粗體、斜體、刪除線、程式碼），外層在前 */
export function markPairs(text: string): MarkPair[] {
  return parse(text).pairs
}

/** 顯示文字中的位置換算回原始文字的位置 */
export function rawOffset(leaves: InlineLeaf[], leafIndex: number, offset: number): number {
  const leaf = leaves[leafIndex]
  return leaf ? leaf.start + Math.min(offset, leaf.text.length) : 0
}
