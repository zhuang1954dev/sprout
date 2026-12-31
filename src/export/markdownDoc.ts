import type { ClipNode } from '../core/clipboardTree'
import { extractTree } from '../core/clipboardTree'
import { normalizeContent } from '../core/content'
import { normalizeNote } from '../core/note'
import type { Canvas, ImageSegment, Segment, Tag } from '../core/model'
import { formulaToText } from '../core/plainTextFormula'
import { normalizeTagName } from '../core/tags'
import { parseInline, parseMarkdown, splitCodeBlocks, stringifyMarkdown } from '@zhuang1954dev/markdown'
import type { Block, CodeBlock, Heading, Inline, ListItem } from '@zhuang1954dev/markdown'

/** 標題最多 6 級：根節點為 #，第 5 層為 ######，更深改為清單 */
const MAX_HEADING_DEPTH = 5

/** 模組的解析與輸出都略過空行：轉換時以這個記號代替節點內容中的一行空行 */
const BLANK_MARK = '\uE000blank\uE000'
const isBlankMark = (line: string | undefined) => line?.trim() === BLANK_MARK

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
   * 節點內容分成第一行與其下的區塊；第一行是程式碼區塊的開頭時，第一行為空，整個區塊寫在下方。
   * 沒有結尾記號的程式碼區塊在節點內延續到最後，輸出時由模組補上結尾，避免延續到後面的節點。
   * 空行以記號代替，內容最後的空行不寫出
   */
  const contentBlocks = (content: Segment[]): { title: string; body: Block[] } => {
    const parts = splitCodeBlocks(linesOf(flattenFirstLine(content)).join('\n'))
    let title = ''
    const body = parts.flatMap(({ code, text }, i): Block[] => {
      if (code) return [codeBlockOf(text)]
      const lines = text.split('\n')
      if (i === 0) title = lines.shift()!.trim()
      if (i === parts.length - 1) while (lines.at(-1)?.trim() === '') lines.pop()
      return lines.length > 0 ? [paragraphOf(lines.map((line) => (line.trim() === '' ? BLANK_MARK : line)).join('\n'))] : []
    })
    return { title, body }
  }

  const blocks: Block[] = []
  const stack: { node: ClipNode; depth: number; siblings: ListItem[] | null }[] = [{ node: root, depth: 0, siblings: null }]
  while (stack.length > 0) {
    const { node, depth, siblings } = stack.pop()!
    const id = node.ref
    const { title, body } = contentBlocks(node.content)
    const text = [escapeTagLike(title), ...(node.tags ?? []).map((tag) => `#${tag.name}`)].join(' ').trim()
    const first = id !== undefined && anchors.has(id) ? `${text} <a id="${id}"></a>`.trimStart() : text
    if (node.note) body.push({ type: 'quote', source: linesOf(node.note).map(trimBlankEnd).join('\n'), children: [] })

    let target = blocks
    if (siblings) {
      // 清單項目的第一行與其後的文字行是同一個段落
      const [next, ...rest] = body
      if (next?.type === 'paragraph') target = [paragraphOf(`${first}\n${next.content.source}`), ...rest]
      else target = first ? [paragraphOf(first), ...body] : body
      siblings.push({ marker: '-', indent: 0, children: target })
    } else {
      blocks.push({ type: 'heading', level: (depth + 1) as Heading['level'], content: { source: first, inline: [] } }, ...body)
    }
    if (node.children.length === 0) continue
    let items: ListItem[] | null = null
    if (depth >= MAX_HEADING_DEPTH) {
      items = []
      target.push({ type: 'list', ordered: false, items })
    }
    for (let i = node.children.length - 1; i >= 0; i--) stack.push({ node: node.children[i], depth: depth + 1, siblings: items })
  }
  // 文字中的錢號已由 formulaToText 跳脫，不需啟用公式擴充
  const lines = stringifyMarkdown({ blocks }).split('\n')
  return { text: lines.map((line) => (isBlankMark(line) ? '' : line)).join('\n'), images }
}

/** 輸出以 source 為準，不需要解析結果 */
const paragraphOf = (source: string): Block => ({ type: 'paragraph', content: { source, inline: [] } })

/** 程式碼區塊的原文（含記號行）轉為模組的區塊，各行去掉行尾空白 */
function codeBlockOf(text: string): CodeBlock {
  const block = parseMarkdown(text).blocks[0] as CodeBlock
  return { ...block, text: trimLines(block.text) }
}

const IMAGE_PATTERN = /!\[([^\]]*)\]\(([^)\s]+)\)/g

/** 行內內容轉為節點內容：公式由模組解析，已知路徑的圖片還原為圖片，其他語法保留原文 */
function toSegments(source: string, images: Map<string, DocImage>): Segment[] {
  const segments: Segment[] = []
  let last = 0
  for (const { start, end, latex, display } of formulasOf(parseInline(source, { formula: true }).inline)) {
    segments.push(...toImages(unescapeDollars(source.slice(last, start)), images))
    segments.push(display ? { type: 'formula', latex, display: true } : { type: 'formula', latex })
    last = end
  }
  segments.push(...toImages(unescapeDollars(source.slice(last)), images))
  return segments
}

/** 依原文順序列出公式，含粗體、連結等片段中的公式 */
function formulasOf(nodes: Inline[]): Extract<Inline, { type: 'formula' }>[] {
  return nodes.flatMap((node) => (node.type === 'formula' ? [node] : 'children' in node ? formulasOf(node.children) : []))
}

const unescapeDollars = (text: string) => text.replaceAll('\\$', '$')

/** 已知路徑的圖片還原為圖片，其他保留為文字 */
function toImages(text: string, images: Map<string, DocImage>): Segment[] {
  const segments: Segment[] = []
  const pushText = (value: string) => segments.push({ type: 'text', text: value })
  let last = 0
  for (const match of text.matchAll(IMAGE_PATTERN)) {
    const image = images.get(match[2])
    if (!image) continue
    pushText(text.slice(last, match.index))
    const size = /(\d+)x(\d+)/.exec(match[1])
    segments.push({
      type: 'image',
      assetId: image.assetId,
      width: size ? Number(size[1]) : image.width,
      height: size ? Number(size[2]) : image.height,
    })
    last = match.index + match[0].length
  }
  pushText(text.slice(last))
  return segments
}

interface Draft {
  /** 內容的各個部分（第一行、段落、程式碼區塊），彼此以換行接起來 */
  content: Segment[][]
  tags: string[]
  /** 備註的各個部分 */
  note: Segment[][]
  children: Draft[]
}

/** 文字中有程式碼區塊以外的 # 標題行 */
export function hasMarkdownHeading(text: string): boolean {
  const pending = [parseMarkdown(text).blocks]
  while (pending.length > 0) {
    for (const block of pending.pop()!) {
      if (block.type === 'heading') return true
      if (block.type === 'list') pending.push(...block.items.map((item) => item.children))
    }
  }
  return false
}

/** 去掉行尾空白與 tab（不用 regex，避免長空白造成平方時間） */
function trimBlankEnd(line: string): string {
  let end = line.length
  while (end > 0 && (line[end - 1] === ' ' || line[end - 1] === '\t')) end--
  return line.slice(0, end)
}

const trimLines = (text: string) => text.split('\n').map(trimBlankEnd).join('\n')

/** 段落中以 > 開頭的行原本寫成 \>；後面有空格時節點文字保留跳脫（顯示為 >），避免變成備註行，沒有空格時還原成 > */
const keepQuoteEscape = (source: string) => source.replace(/^> /gm, '\\> ')

/** 各行之間的空行改寫成「空行、記號、空行」，記號成為單獨的段落；縮排同下一行，留在同一個清單項目中 */
function markBlankLines(text: string): string {
  const output: string[] = []
  let blanks = 0
  for (const line of text.replace(/\r\n?/g, '\n').split('\n')) {
    if (line.trim() === '') {
      blanks++
      continue
    }
    if (blanks > 0 && output.length > 0) {
      const indent = line.slice(0, line.length - line.trimStart().length)
      for (; blanks > 0; blanks--) output.push('', indent + BLANK_MARK)
      output.push('')
    }
    blanks = 0
    output.push(line)
  }
  return output.join('\n')
}

/** 程式碼區塊中的空行還原成原本的行數 */
const unmarkBlankLines = (code: string) =>
  code
    .split('\n')
    .filter((line, i, lines) => !isBlankMark(line) && !(isBlankMark(lines[i - 1]) && !isBlankMark(lines[i + 1])))
    .join('\n')

const isBlankBlock = (block: Block | undefined) => block?.type === 'paragraph' && isBlankMark(block.content.source)

export interface ParseDocOptions {
  /** 節點內容中的空行留在節點內容裡；省略時略過空行 */
  keepBlankLines?: boolean
}

/** 各部分以換行接起來 */
const joinParts = (parts: Segment[][]): Segment[] =>
  parts.flatMap((part, i): Segment[] => (i > 0 ? [{ type: 'text', text: '\n' }, ...part] : part))

/**
 * 完整 Markdown 轉回節點樹：第一個標題（或第一行）為根節點，其後的標題依層級成為子節點，
 * 清單依縮排接在最近的標題下，引用成為備註，其他內容（含程式碼區塊、有序清單）併入目前節點成為下一行；沒有內容時回傳 null
 */
export function parseMarkdownDoc(text: string, images: DocImage[], { keepBlankLines = false }: ParseDocOptions = {}): ClipNode | null {
  const byPath = new Map(images.map((image) => [image.path, image]))
  const segmentsOf = (source: string) => toSegments(source, byPath)
  let root: Draft | null = null
  let baseLevel = 1
  let stack: { draft: Draft; depth: number }[] = []
  let current: Draft | null = null
  let headingDepth = 0
  let listIndents: number[] = []
  /** 目前節點還沒寫入的空行：後面有文字時才寫入，節點最後與備註前後的空行不保留 */
  let blanks = 0
  let afterNote = false

  /** 備註的各個部分：程式碼區塊保留原文，其他文字解析公式 */
  const noteParts = (source: string): Segment[][] =>
    splitCodeBlocks(trimLines(source)).map(({ code, text: part }) => (code ? toImages(part, byPath) : segmentsOf(part)))
  const setRoot = (title: string, tags: string[] = []) => {
    root = { content: [segmentsOf(title)], tags, note: [], children: [] }
    stack = [{ draft: root, depth: 0 }]
    current = root
  }
  /** 新增節點：rest 為第一行之後同一段落的文字（含開頭的換行） */
  const attach = (depth: number, line: string, rest = ''): number => {
    const { text: title, tags } = splitTags(line)
    const draft: Draft = { content: [segmentsOf(title + rest)], tags, note: [], children: [] }
    while (stack.length > 1 && stack[stack.length - 1].depth >= depth) stack.pop()
    const parent = stack[stack.length - 1]
    parent.draft.children.push(draft)
    const actual = parent.depth + 1
    stack.push({ draft, depth: actual })
    current = draft
    blanks = 0
    afterNote = false
    return actual
  }
  /** 內容接在目前節點的下一行，前面的空行一起寫入 */
  const pushContent = (content: Segment[]) => {
    for (; blanks > 0; blanks--) current!.content.push([])
    current!.content.push(content)
  }
  /** 文字接在目前節點的下一行；還沒有節點時成為根節點 */
  const append = (source: string) => {
    if (current) pushContent(segmentsOf(source))
    else setRoot(source)
  }
  const appendCode = ({ fence, language, text: code }: CodeBlock) => {
    const content = toImages(`${fence}${language}\n${unmarkBlankLines(trimLines(code))}${fence}`, byPath)
    if (!current) setRoot('')
    // 第一行是空的，內容以程式碼區塊開頭：還原成節點第一行就是程式碼區塊
    const { content: parts, note } = current!
    if (parts.length === 1 && normalizeContent(parts[0]).length === 0 && note.length === 0) {
      parts.pop()
      blanks = 0
    }
    pushContent(content)
  }
  /** 清單項目：回傳還沒處理的內容 */
  const addItem = ({ marker, indent, children: all }: ListItem, ordered: boolean): Block[] => {
    // 記號那一行沒有文字時，後面的空行不算內容
    const start = all.findIndex((block) => !isBlankBlock(block))
    const children = start < 0 ? [] : all.slice(start)
    const [first] = children
    const source = first?.type === 'paragraph' ? first.content.source : ''
    const lineEnd = source.indexOf('\n')
    const line = lineEnd < 0 ? source : source.slice(0, lineEnd)
    const rest = lineEnd < 0 ? '' : keepQuoteEscape(source.slice(lineEnd))
    if (ordered || !current) append(`${marker} ${line}`.trimEnd() + rest)
    else {
      while (listIndents.length > 0 && listIndents[listIndents.length - 1] >= indent) listIndents.pop()
      const level = listIndents.length
      listIndents.push(indent)
      attach(headingDepth + 1 + level, line, rest)
    }
    return first?.type === 'paragraph' ? children.slice(1) : children
  }

  // 以堆疊依文件順序處理，層級很深的清單也能轉換
  const { blocks } = parseMarkdown(keepBlankLines ? markBlankLines(text) : text, { formula: true, escapedDollarAsFormula: true })
  const pending: (Block | { item: ListItem; ordered: boolean })[] = blocks.reverse()
  const pushAll = (items: typeof pending) => {
    for (let i = items.length - 1; i >= 0; i--) pending.push(items[i])
  }
  while (pending.length > 0) {
    const block = pending.pop()!
    if (!('item' in block)) {
      if (isBlankBlock(block)) {
        if (!afterNote) blanks++
        continue
      }
      afterNote = block.type === 'quote'
      if (afterNote) blanks = 0
    }
    if ('item' in block) pushAll(addItem(block.item, block.ordered))
    else if (block.type === 'list') pushAll(block.items.map((item) => ({ item, ordered: block.ordered })))
    else if (block.type === 'paragraph') append(keepQuoteEscape(block.content.source))
    else if (block.type === 'code') appendCode(block)
    else if (block.type === 'quote') {
      // 文件以引用開頭時，第一行是根節點的文字，其餘是備註
      const [first, ...rest] = block.source.split('\n')
      if (!current) setRoot(`> ${first}`)
      else rest.unshift(first)
      if (rest.length > 0) current!.note.push(...noteParts(rest.join('\n')))
    } else if (block.type === 'heading') {
      const { source } = block.content
      if (root) {
        headingDepth = attach(Math.max(1, block.level - baseLevel), source)
        listIndents = []
      } else {
        const { text: title, tags } = splitTags(source)
        setRoot(title, tags)
        baseLevel = block.level
      }
    }
  }
  if (!root) return null

  const toClip = (draft: Draft): ClipNode => {
    const clip: ClipNode = { content: normalizeContent(joinParts(draft.content)), style: {}, collapsed: false, children: [] }
    const note = normalizeNote(joinParts(draft.note))
    if (note) clip.note = note
    if (draft.tags.length > 0) clip.tags = draft.tags.map((name) => ({ name }))
    return clip
  }
  const tree = toClip(root)
  const drafts: [Draft, ClipNode][] = [[root, tree]]
  while (drafts.length > 0) {
    const [draft, node] = drafts.pop()!
    for (const child of draft.children) {
      const clip = toClip(child)
      node.children.push(clip)
      drafts.push([child, clip])
    }
  }
  return tree
}
