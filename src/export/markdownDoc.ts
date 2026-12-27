import type { ClipNode } from '../core/clipboardTree'
import { extractTree } from '../core/clipboardTree'
import { closesFence, openFence } from '../core/codeBlock'
import type { Fence } from '../core/codeBlock'
import { normalizeContent } from '../core/content'
import { normalizeNote } from '../core/note'
import type { Canvas, ImageSegment, Segment, Tag } from '../core/model'
import { formulaToText, parseFormulaText } from '../core/plainTextFormula'
import { normalizeTagName } from '../core/tags'

/** 標題最多 6 級：根節點為 #，第 5 層為 ######，更深改為清單 */
const MAX_HEADING_DEPTH = 5
const INDENT = '  '

export interface DocImage {
  /** 文件中的相對路徑，例如 images/1.png */
  path: string
  assetId: string
  width: number
  height: number
}

export interface MarkdownDoc {
  text: string
  images: DocImage[]
}

export interface DocOptions {
  /** 圖片副檔名 */
  extensionOf?: (assetId: string) => string
  /** 多份文件共用的圖片清單，讓圖片編號不重複；沒有時各自從 1 開始 */
  images?: DocImage[]
  /** 轉換節點文字（例如把畫布連結換成檔案路徑） */
  rewriteText?: (text: string) => string
  /** 這些節點在第一行後面加上 <a id> 錨點 */
  anchors?: ReadonlySet<string>
  /** 檔案的標籤清單，用來寫出節點的標籤（toMarkdownDoc 使用） */
  tags?: Record<string, Tag>
}

/** 段落行開頭若會被當成標題或清單，加上跳脫 */
function escapeLine(line: string): string {
  if (/^(#|[-*+>](\s|$)|```|~~~)/.test(line)) return `\\${line}`
  return line.replace(/^(\d+)([.)])(?=\s|$)/, '$1\\$2')
}

/** 第一行最後一段以 # 開頭（可能被當成標籤）時，在它前面加上 \ */
function escapeTagLike(line: string): string {
  return line.replace(/(^|\s)(\\*#\S*)$/, '$1\\$2')
}

/** 第一行最後的 #名稱 取出為標籤，其後被跳脫的 \# 還原 */
function splitTags(line: string): { text: string; tags: string[] } {
  const words = line.split(/([ \t]+)/)
  const tags: string[] = []
  while (words.length > 0) {
    const last = words[words.length - 1]
    const name = last.startsWith('#') ? normalizeTagName(last.slice(1)) : null
    if (!name) break
    tags.unshift(name)
    words.pop()
    words.pop()
  }
  const text = words.join('')
  return { text: text.replace(/(^|\s)\\(\\*#\S*)$/, '$1$2'), tags }
}

function unescapeLine(line: string): string {
  if (/^\\(#|[-*+](\s|$)|```|~~~)/.test(line)) return line.slice(1)
  return line.replace(/^(\d+)\\([.)])(?=\s|$)/, '$1$2')
}

/**
 * 第一行（標題或清單項目）只能有一行：其中的區塊公式把換行合併成空白，
 * 例如 `$$` 換行 `A = 1 \\` 換行 `C = 2` 換行 `$$` 寫成 `$$ A = 1 \\ C = 2 $$`
 */
function flattenFirstLine(content: Segment[]): Segment[] {
  let first = true
  return content.map((segment) => {
    if (!first) return segment
    if (segment.type === 'text' && segment.text.includes('\n')) first = false
    if (segment.type !== 'formula' || !segment.display) return segment
    return { ...segment, latex: segment.latex.replace(/[ \t]*\n[ \t]*/g, ' ') }
  })
}

/** 心智圖轉為完整 Markdown：標題層級、段落、$...$ 與 $$...$$ 公式、圖片以相對路徑引用 */
export function toMarkdownDoc(canvas: Canvas, options: DocOptions = {}): MarkdownDoc {
  const tree = extractTree(canvas, canvas.rootId, options.tags)
  return tree ? treeToMarkdown(tree, options) : { text: '\n', images: options.images ?? [] }
}

/** 分支轉為 Markdown：分支頂端為 #，格式同 toMarkdownDoc；錨點依節點的 ref */
export function treeToMarkdown(
  root: ClipNode,
  { extensionOf = () => 'png', images = [], rewriteText = (text) => text, anchors = new Set() }: DocOptions = {},
): MarkdownDoc {
  const pathOf = (image: ImageSegment) => {
    let found = images.find((item) => item.assetId === image.assetId)
    if (!found) {
      found = {
        path: `images/${images.length + 1}.${extensionOf(image.assetId)}`,
        assetId: image.assetId,
        width: image.width,
        height: image.height,
      }
      images.push(found)
    }
    return found.path
  }
  const linesOf = (content: Segment[]): string[] => {
    const lines = ['']
    for (const segment of formulaToText(content, true)) {
      if (segment.type === 'image') {
        lines[lines.length - 1] += `![圖片 ${segment.width}x${segment.height}](${pathOf(segment)})`
      } else if (segment.type === 'text') {
        const [first, ...rest] = rewriteText(segment.text).split('\n')
        lines[lines.length - 1] += first
        lines.push(...rest)
      }
    }
    return lines
  }

  /**
   * 節點內容的各行：一般行去掉前後空白、略過空行並加跳脫；程式碼區塊（含記號行）原樣保留，只去掉行尾空白，沒有結尾記號時補上。
   * 第一行是程式碼區塊的開頭時，標題為空，整個區塊寫在下方段落
   */
  const contentLines = (content: Segment[]): { title: string; body: string[] } => {
    const lines = linesOf(flattenFirstLine(content))
    const result: { text: string; code: boolean }[] = []
    let fence: Fence | null = null
    for (const line of lines) {
      if (fence) {
        if (closesFence(line, fence)) fence = null
        result.push({ text: trimBlankEnd(line), code: true })
        continue
      }
      fence = openFence(line)
      result.push(fence ? { text: trimBlankEnd(line), code: true } : { text: line.trim(), code: false })
    }
    // 沒有結尾記號的程式碼區塊在節點內延續到最後；寫出時補上結尾，避免延續到後面的節點
    if (fence) result.push({ text: fence.char.repeat(fence.length), code: true })
    const [first, ...rest] = result
    const body = first.code ? result : rest
    return {
      title: first.code ? '' : first.text,
      body: body.filter((line) => line.code || line.text !== '').map((line) => (line.code ? line.text : escapeLine(line.text))),
    }
  }

  const blocks: { item: boolean; text: string }[] = []
  const stack = [{ node: root, depth: 0 }]
  while (stack.length > 0) {
    const { node, depth } = stack.pop()!
    const id = node.ref
    const { title, body: rest } = contentLines(node.content)
    const text = [escapeTagLike(title), ...(node.tags ?? []).map((tag) => `#${tag.name}`)].join(' ').trim()
    const first = id !== undefined && anchors.has(id) ? `${text} <a id="${id}"></a>`.trimStart() : text
    // 備註：每行前面加 > ，保留行首縮排
    const note = node.note ? linesOf(node.note).map((line) => trimBlankEnd(line)).map((line) => (line ? `> ${line}` : '>')) : []
    const body = [...rest, ...note]
    if (depth <= MAX_HEADING_DEPTH) {
      const heading = `${'#'.repeat(depth + 1)} ${first}`.trimEnd()
      blocks.push({ item: false, text: [heading, ...body].join('\n') })
    } else {
      const indent = INDENT.repeat(depth - MAX_HEADING_DEPTH - 1)
      const item = `${indent}- ${first}`.trimEnd()
      blocks.push({ item: true, text: [item, ...body.map((line) => (line ? `${indent}${INDENT}${line}` : ''))].join('\n') })
    }
    for (let i = node.children.length - 1; i >= 0; i--) stack.push({ node: node.children[i], depth: depth + 1 })
  }

  let text = ''
  blocks.forEach((block, i) => {
    if (i > 0) text += block.item && blocks[i - 1].item ? '\n' : '\n\n'
    text += block.text
  })
  return { text: text + '\n', images }
}

const IMAGE_PATTERN = /!\[([^\]]*)\]\(([^)\s]+)\)/g

function lineContent(line: string, images: Map<string, DocImage>): Segment[] {
  const segments: Segment[] = []
  let last = 0
  for (const match of line.matchAll(IMAGE_PATTERN)) {
    const image = images.get(match[2])
    if (!image) continue
    segments.push(...parseFormulaText(line.slice(last, match.index), true))
    const size = /(\d+)x(\d+)/.exec(match[1])
    segments.push({
      type: 'image',
      assetId: image.assetId,
      width: size ? Number(size[1]) : image.width,
      height: size ? Number(size[2]) : image.height,
    })
    last = match.index + match[0].length
  }
  segments.push(...parseFormulaText(line.slice(last), true))
  return segments
}

interface Draft {
  lines: string[]
  tags: string[]
  /** 備註的各行（已去掉開頭的 >） */
  note: string[]
  /** 標題為空，下方段落以程式碼區塊開頭：還原成節點第一行就是程式碼區塊 */
  codeFirst?: boolean
  /** 空行出現在 lines、note 的第幾行之前（區塊公式不跨過空行） */
  lineBreaks: number[]
  noteBreaks: number[]
  children: Draft[]
}

const HEADING = /^ {0,3}(#{1,6})(?:[ \t]+(.*))?$/
const LIST_ITEM = /^([ \t]*)[-*+](?:[ \t]+(.*))?$/
const FENCE = /^[ \t]*(```|~~~)/

/** 文字中有程式碼區塊以外的 # 標題行 */
export function hasMarkdownHeading(text: string): boolean {
  let fence: string | null = null
  for (const line of text.split(/\r?\n/)) {
    const marker = FENCE.exec(line)?.[1] ?? null
    if (fence === null && marker === null && HEADING.test(line)) return true
    if (fence === null) fence = marker
    else if (marker === fence) fence = null
  }
  return false
}
const NOTE_LINE = /^[ \t]*> ?(.*)$/

/** 去掉行尾空白與 tab（不用 regex，避免長空白造成平方時間） */
function trimBlankEnd(line = ''): string {
  let end = line.length
  while (end > 0 && (line[end - 1] === ' ' || line[end - 1] === '\t')) end--
  return line.slice(0, end)
}

/**
 * 完整 Markdown 轉回節點樹：第一個標題（或第一行）為根節點，其後的標題依層級成為子節點，
 * 清單依縮排接在最近的標題下，其他文字行（含程式碼區塊內的每一行）併入目前節點成為下一行；沒有內容時回傳 null
 */
export function parseMarkdownDoc(text: string, images: DocImage[]): ClipNode | null {
  const byPath = new Map(images.map((image) => [image.path, image]))
  let root: Draft | null = null
  let baseLevel = 1
  let stack: { draft: Draft; depth: number }[] = []
  let current: Draft | null = null
  let headingDepth = 0
  let listIndents: number[] = []
  /** 目前的程式碼區塊與開頭記號行的縮排（區塊內各行去掉同樣多的縮排） */
  let fence: { fence: Fence; indent: number } | null = null

  const attach = (depth: number, line: string): number => {
    const { text, tags } = splitTags(line)
    const draft: Draft = { lines: [text], tags, note: [], lineBreaks: [], noteBreaks: [], children: [] }
    while (stack.length > 1 && stack[stack.length - 1].depth >= depth) stack.pop()
    const parent = stack[stack.length - 1]
    parent.draft.children.push(draft)
    const actual = parent.depth + 1
    stack.push({ draft, depth: actual })
    current = draft
    return actual
  }

  for (const raw of text.replace(/\r\n?/g, '\n').split('\n')) {
    const body = raw.trimStart()
    if (fence !== null) {
      // 程式碼區塊內：空行保留，各行去掉開頭記號行的縮排，`#`、`>` 開頭的行不是標題或備註
      if (closesFence(body, fence.fence)) {
        fence = null
        current!.lines.push(body.trimEnd())
        continue
      }
      let at = 0
      while (at < fence.indent && (raw[at] === ' ' || raw[at] === '\t')) at++
      current!.lines.push(trimBlankEnd(raw.slice(at)))
      continue
    }
    if (raw.trim() === '') {
      const draft = current as Draft | null
      draft?.lineBreaks.push(draft.lines.length)
      draft?.noteBreaks.push(draft.note.length)
      continue
    }
    const opened = openFence(body)
    if (opened) {
      fence = { fence: opened, indent: raw.length - body.length }
      if (!root) {
        root = { lines: [body.trimEnd()], tags: [], note: [], lineBreaks: [], noteBreaks: [], children: [] }
        stack = [{ draft: root, depth: 0 }]
        current = root
        continue
      }
      const draft = current!
      if (draft.lines.length === 1 && draft.lines[0] === '' && draft.note.length === 0) draft.codeFirst = true
      draft.lines.push(body.trimEnd())
      continue
    }
    const heading = HEADING.exec(raw)
    const item = heading ? null : LIST_ITEM.exec(raw)
    if (!root) {
      const first = heading ? splitTags(trimBlankEnd(heading[2])) : { text: raw.trim(), tags: [] }
      root = { lines: [first.text], tags: first.tags, note: [], lineBreaks: [], noteBreaks: [], children: [] }
      baseLevel = heading ? heading[1].length : 1
      stack = [{ draft: root, depth: 0 }]
      current = root
      continue
    }
    if (heading) {
      headingDepth = attach(Math.max(1, heading[1].length - baseLevel), trimBlankEnd(heading[2]))
      listIndents = []
    } else if (item) {
      const indent = item[1].replace(/\t/g, INDENT).length
      while (listIndents.length > 0 && listIndents[listIndents.length - 1] >= indent) listIndents.pop()
      const level = listIndents.length
      listIndents.push(indent)
      attach(headingDepth + 1 + level, trimBlankEnd(item[2]))
    } else {
      const note = NOTE_LINE.exec(raw)
      if (note) current!.note.push(trimBlankEnd(note[1]))
      else current!.lines.push(unescapeLine(raw.trim()))
    }
  }
  if (!root) return null

  /** 各行接回內容；區塊公式可以跨行，但不跨過原本的空行 */
  const joinLines = (lines: string[], breaks: number[]): Segment[] => {
    const content: Segment[] = []
    let start = 0
    for (const end of [...breaks.filter((at) => at > 0 && at < lines.length), lines.length]) {
      if (end <= start) continue
      if (start > 0) content.push({ type: 'text', text: '\n' })
      content.push(...lineContent(lines.slice(start, end).join('\n'), byPath))
      start = end
    }
    return content
  }
  const toClip = (draft: Draft): ClipNode => {
    const lines = draft.codeFirst ? draft.lines.slice(1) : draft.lines
    const breaks = draft.codeFirst ? draft.lineBreaks.map((at) => at - 1) : draft.lineBreaks
    const clip: ClipNode = { content: normalizeContent(joinLines(lines, breaks)), style: {}, collapsed: false, children: [] }
    const note = normalizeNote(joinLines(draft.note, draft.noteBreaks))
    if (note) clip.note = note
    if (draft.tags.length > 0) clip.tags = draft.tags.map((name) => ({ name }))
    return clip
  }
  const tree = toClip(root)
  const pending: [Draft, ClipNode][] = [[root, tree]]
  while (pending.length > 0) {
    const [draft, node] = pending.pop()!
    for (const child of draft.children) {
      const clip = toClip(child)
      node.children.push(clip)
      pending.push([child, clip])
    }
  }
  return tree
}
