import { escapeDollars } from './formula'
import { closesFence, escapeLine, mapOutsideCode } from './syntax'
import { tableLines } from './table'
import type { Block, CodeBlock, MarkdownOptions, StringifyMarkdown } from './types'

const trimmedLines = (source: string, options: MarkdownOptions) =>
  (options.formula ? escapeDollars(source, options) : source).split('\n').map((line) => line.trim())

const nonBlankLines = (source: string, options: MarkdownOptions) => trimmedLines(source, options).filter((line) => line !== '')

function codeLines({ fence, language, text }: CodeBlock): string[] {
  const lines = text === '' ? [] : text.replace(/\n$/, '').split('\n')
  let marker = fence
  while (lines.some((line) => closesFence(line.trimStart(), marker))) marker += marker[0]
  // 語言名稱以記號開頭時隔一個空白，避免和開頭記號連在一起
  const space = language.startsWith(marker[0]) ? ' ' : ''
  return [marker + space + language, ...lines, marker]
}

/** 清單以外的區塊寫成的各行 */
function linesOf(block: Exclude<Block, { type: 'list' }>, options: MarkdownOptions): string[] {
  switch (block.type) {
    case 'heading':
      return [`${'#'.repeat(block.level)} ${nonBlankLines(block.content.source, options).join(' ')}`.trimEnd()]
    case 'paragraph':
      return nonBlankLines(block.content.source, options).map(escapeLine)
    case 'quote':
      return (options.formula ? mapOutsideCode(block.source, (text) => escapeDollars(text, options)) : block.source)
        .split('\n')
        .map((line) => (line ? `> ${line}` : '>'))
    case 'code':
      return codeLines(block)
    case 'table':
      return tableLines(block, options, (source) => nonBlankLines(source, options).join(' '))
  }
}

/** 兩個相鄰的區塊之間要不要空一行 */
function needsBlank(previous: Block, next: Block, inItem: boolean): boolean {
  // 項目中的段落後面接編號不是 1 的有序清單時要空行，否則會併入段落
  if (next.type === 'list') return !inItem || previous.type === 'list' || (next.ordered && parseInt(next.items[0]?.marker) !== 1)
  if (next.type === 'heading' || previous.type === 'list' || previous.type === 'quote') return true
  if (next.type === 'table' || previous.type === 'table') return true
  return previous.type === 'paragraph' && next.type === 'paragraph'
}

type Task = { block: Block; indent: string; previous?: Block; inItem: boolean } | { marker: string; indent: string; children: Block[] }

/** 文件結構輸出為 Markdown；標題、段落與程式碼區塊之間不空行，表格前後空一行，清單項目之間不空行 */
export const stringifyMarkdown: StringifyMarkdown = ({ blocks }, options = {}) => {
  const output: string[] = []
  // 以堆疊取代遞迴，層級很深的清單也能輸出
  const tasks: Task[] = []
  const push = (children: Block[], indent: string, inItem: boolean, from = 0) => {
    for (let i = children.length - 1; i >= from; i--) {
      tasks.push({ block: children[i], indent, previous: children[i - 1], inItem })
    }
  }
  const write = (lines: string[], indent: string) => {
    for (const line of lines) output.push(line ? indent + line : '')
  }

  push(blocks, '', false)
  while (tasks.length > 0) {
    const task = tasks.pop()!
    if ('marker' in task) {
      const { marker, indent, children } = task
      const inner = indent + ' '.repeat(marker.length + 1)
      const [first] = children
      if (first?.type === 'paragraph') {
        // 項目的第一行一律是文字，不需要跳脫
        const [title, ...rest] = trimmedLines(first.content.source, options)
        write([`${marker} ${title}`.trimEnd()], indent)
        write(rest.filter((line) => line !== '').map(escapeLine), inner)
        push(children, inner, true, 1)
      } else {
        write([marker], indent)
        push(children, inner, true)
      }
      continue
    }
    const { block, indent, previous, inItem } = task
    if (previous && needsBlank(previous, block, inItem)) output.push('')
    if (block.type === 'list') {
      for (let i = block.items.length - 1; i >= 0; i--) {
        const { marker, children } = block.items[i]
        tasks.push({ marker, children, indent })
      }
    } else write(linesOf(block, options), indent)
  }
  return output.length > 0 ? `${output.join('\n')}\n` : ''
}
