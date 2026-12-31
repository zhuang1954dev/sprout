import { parseInline as parseMarkdownInline } from '@zhuang1954dev/markdown'
import type { Inline, InlineContent, MarkdownOptions } from '@zhuang1954dev/markdown'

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
export const INLINE_OPTIONS: MarkdownOptions = { image: false, strikethrough: true, isLink: (target) => SAFE_LINK.test(target) }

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

/** 顯示文字 text 對應到原始文字 raw 的各段；text 是 raw 去掉部分跳脫用的 \ */
function alignText(text: string, raw: string): { text: string; at: number }[] {
  if (text === raw) return [{ text, at: 0 }]
  const parts: { text: string; at: number }[] = []
  let from = 0
  let skipped = 0
  for (let i = 0; i < text.length; i++) {
    if (text[i] === raw[i + skipped]) continue
    if (i > from) parts.push({ text: text.slice(from, i), at: from + skipped })
    from = i
    skipped++
  }
  parts.push({ text: text.slice(from), at: from + skipped })
  return parts
}

/** 模組的行內片段轉為顯示文字、記號範圍與記號配對；nodes 涵蓋原始文字 source 從 from 開始的一段 */
function collect(source: string, nodes: Inline[], from: number, marks: Mark[], link: string | undefined, result: Result) {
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
      collect(source, node.children, start + 1, marks, node.url, result)
    } else if (node.type !== 'image' && node.type !== 'formula') {
      const { mark, length } = PAIRED[node.type]
      const open: [number, number] = [start, start + length]
      const close: [number, number] = [end - length, end]
      result.markers.push(open, close)
      result.pairs.push({ mark, open, close })
      if (node.type === 'code') {
        for (const { text, at } of alignText(node.text, source.slice(open[1], close[0]))) leaf(text, open[1] + at, [...marks, mark])
      } else collect(source, node.children, open[1], [...marks, mark], link, result)
    }
  }
}

function convert({ source, inline }: InlineContent): Result {
  const result: Result = { leaves: [], markers: [], pairs: [] }
  collect(source, inline, 0, [], undefined, result)
  return result
}

const parse = (text: string) => convert(parseMarkdownInline(text, INLINE_OPTIONS))

/** 模組的行內解析結果轉為顯示用的文字 */
export const toLeaves = (content: InlineContent): InlineLeaf[] => convert(content).leaves

/**
 * 解析行內 Markdown：**粗體**、*斜體*、~~刪除線~~、`程式碼`、[文字](網址)；
 * 記號不跨行，網址只接受 http、https、mailto、canvas，\ 跳脫記號字元
 */
export function parseInline(text: string): InlineLeaf[] {
  return parse(text).leaves
}

/** 文字中的一個 [名稱](網址) 連結；start／end 為整段語法的範圍，label 為原始文字（含跳脫字元） */
export interface LinkAt {
  start: number
  end: number
  label: string
  url: string
}

/** 文字中的所有連結；isLink 決定哪些網址算連結 */
export function linksIn(text: string, isLink: (target: string) => boolean = (target) => SAFE_LINK.test(target)): LinkAt[] {
  const collectLinks = (nodes: Inline[]): LinkAt[] =>
    nodes.flatMap((node) => {
      if (node.type === 'link') {
        const labelEnd = node.children.at(-1)!.end
        return [{ start: node.start, end: node.end, label: text.slice(node.start + 1, labelEnd), url: node.url }]
      }
      return 'children' in node ? collectLinks(node.children) : []
    })
  return collectLinks(parseMarkdownInline(text, { ...INLINE_OPTIONS, isLink }).inline)
}

/** 原始文字中記號字元的範圍（編輯時加淺色標示） */
export function inlineMarkers(text: string): [number, number][] {
  return parse(text).markers.sort((a, b) => a[0] - b[0])
}

/** 文字中的行內格式記號配對（粗體、斜體、刪除線、程式碼），外層在前 */
export function markPairs(text: string): MarkPair[] {
  return parse(text).pairs
}
