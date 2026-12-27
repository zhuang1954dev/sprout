import type { Inline, InlineContent } from './types'

const IMAGE = /!\[([^\]\n]*)\]\(([^)\s]+)\)/g

export function parseInline(source: string): InlineContent {
  const inline: Inline[] = []
  let last = 0
  for (const match of source.matchAll(IMAGE)) {
    if (match.index > last) inline.push({ type: 'text', text: source.slice(last, match.index) })
    inline.push({ type: 'image', path: match[2], alt: match[1] })
    last = match.index + match[0].length
  }
  if (last < source.length) inline.push({ type: 'text', text: source.slice(last) })
  return { source, inline }
}
