import { parseInlineContent, prepareSource } from './inline'
import { closesFence, openFence, unescapeLine } from './syntax'
import type { Block, CodeBlock, Heading, InlineContent, List, MarkdownOptions, Paragraph, ParseMarkdown, Quote } from './types'

const HEADING = /^(#{1,6})(?:[ \t]+(.*))?$/
const LIST_ITEM = /^([-*+]|\d{1,9}[.)])(?:[ \t]+(.*))?$/
/** 縮排中的 tab 算幾個空白 */
const TAB = '  '
/** 引用最多解析幾層，更深的 `>` 保留為文字，避免一行大量的 `>` 花費過長時間 */
const MAX_QUOTE_DEPTH = 100

/** 目前所在的清單項目：indent 為記號的縮排，content 為內容的縮排 */
interface OpenItem {
  indent: number
  content: number
  ordered: boolean
  children: Block[]
}

/** 解析一層區塊；引用的內容不在這裡解析，由呼叫端依 source 處理 */
function parseBlocks(source: string, blocks: Block[], quotesAllowed: boolean, options: MarkdownOptions): Quote[] {
  const inlineOf = (text: string): InlineContent => ({ source: text, inline: parseInlineContent(text, options) })
  const quotes: Quote[] = []
  const paragraphs: { block: Paragraph; lines: string[] }[] = []
  const items: OpenItem[] = []
  let paragraph: string[] | null = null
  let quote: string[] | null = null
  const quoteLines: string[][] = []
  let code: { block: CodeBlock; lines: string[]; indent: number } | null = null

  /** 縮排比項目記號深的內容屬於該項目 */
  const containerAt = (indent: number): Block[] => {
    while (items.length > 0 && items[items.length - 1].indent >= indent) items.pop()
    return items.at(-1)?.children ?? blocks
  }
  const openParagraph = (container: Block[], line: string) => {
    const block: Paragraph = { type: 'paragraph', content: { source: '', inline: [] } }
    paragraph = [line]
    paragraphs.push({ block, lines: paragraph })
    container.push(block)
  }
  const closeCode = () => {
    code!.block.text = code!.lines.map((line) => `${line}\n`).join('')
    code = null
  }

  for (const raw of source.split('\n')) {
    const leading = /^[ \t]*/.exec(raw)![0]
    const body = raw.slice(leading.length)
    if (code) {
      if (closesFence(body, code.block.fence)) closeCode()
      else code.lines.push(raw.slice(Math.min(leading.length, code.indent)))
      continue
    }
    if (body.trim() === '') {
      paragraph = null
      quote = null
      continue
    }
    if (quotesAllowed && body.startsWith('>')) {
      const line = body.slice(body.startsWith('> ') ? 2 : 1)
      if (quote) quote.push(line)
      else {
        const block: Quote = { type: 'quote', source: '', children: [] }
        containerAt(leading.replaceAll('\t', TAB).length).push(block)
        quote = [line]
        quoteLines.push(quote)
        quotes.push(block)
      }
      paragraph = null
      continue
    }
    quote = null

    const indent = leading.replaceAll('\t', TAB).length
    const fence = openFence(body)
    if (fence) {
      const block: CodeBlock = { type: 'code', ...fence, text: '' }
      containerAt(indent).push(block)
      code = { block, lines: [], indent: leading.length }
      paragraph = null
      continue
    }
    const heading = HEADING.exec(body)
    if (heading) {
      const parent = items.findLast((item) => item.indent < indent)
      if (indent - (parent?.content ?? 0) <= 3) {
        const level = heading[1].length as Heading['level']
        containerAt(indent).push({ type: 'heading', level, content: inlineOf((heading[2] ?? '').trim()) })
        paragraph = null
        continue
      }
    }
    const item = LIST_ITEM.exec(body)
    const ordered = item !== null && item[1].length > 1
    // 段落中只有編號 1 能開始新的有序清單，避免「2026. 」開頭的一行變成清單（CommonMark）
    if (item && !(paragraph && ordered && parseInt(item[1]) !== 1 && !items.some((open) => open.ordered))) {
      const [, marker, text = ''] = item
      const container = containerAt(indent)
      const previous = container.at(-1)
      let list: List
      if (previous?.type === 'list' && previous.items[0].marker.at(-1) === marker.at(-1)) list = previous
      else container.push((list = { type: 'list', ordered, items: [] }))
      const children: Block[] = []
      list.items.push({ marker, children })
      items.push({ indent, content: indent + marker.length + 1, ordered, children })
      paragraph = null
      if (text.trim()) openParagraph(children, text.trim())
      continue
    }
    const line = unescapeLine(body.trim())
    if (paragraph) (paragraph as string[]).push(line)
    else openParagraph(containerAt(indent), line)
  }
  if (code) closeCode()

  for (const { block, lines } of paragraphs) block.content = inlineOf(lines.join('\n'))
  quotes.forEach((block, i) => (block.source = quoteLines[i].join('\n')))
  return quotes
}

/**
 * 解析 CommonMark 的標題、段落、清單、引用、程式碼區塊，其他區塊語法（例如 `---`、HTML）保留為段落文字。
 * 與 CommonMark 不同的地方：
 * - 清單項目的縮排比上一個項目深就是下一層，不要求對齊內容
 * - 清單項目的第一行一律是段落文字，不再解析其中的標題、引用等區塊
 * - 引用只包含 `>` 開頭的行
 * - 標題結尾的 `#` 保留為文字
 */
export const parseMarkdown: ParseMarkdown = (text, options = {}) => {
  const blocks: Block[] = []
  let level = parseBlocks(prepareSource(text.replace(/\r\n?/g, '\n'), options), blocks, true, options)
  for (let depth = 1; level.length > 0; depth++) {
    level = level.flatMap((quote) => parseBlocks(quote.source, quote.children, depth < MAX_QUOTE_DEPTH, options))
  }
  return { blocks }
}
