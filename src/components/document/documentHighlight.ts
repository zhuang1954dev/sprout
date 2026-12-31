import { codeBlockRanges } from '../../core/codeBlock'
import { formulaRanges } from '../../core/plainTextFormula'

const FORMULA = 'mind-formula-source'
const MARKER = 'mind-document-marker'
const NODE = 'mind-document-node'

const supported = () => typeof Highlight !== 'undefined' && 'highlights' in CSS

interface Source {
  text: string
  /** 每個文字節點在 text 中的起點 */
  parts: { node: Text; start: number }[]
}

function read(root: HTMLElement): Source {
  const source: Source = { text: '', parts: [] }
  const walk = (node: Node) => {
    if (node instanceof Text) {
      source.parts.push({ node, start: source.text.length })
      source.text += node.data
    } else if (node instanceof HTMLBRElement) source.text += '\n'
    else node.childNodes.forEach(walk)
  }
  walk(root)
  return source
}

/** 內容每次改變都會重新標示，用不跟著內容移動的 StaticRange：上千個節點時，一般的 Range 會讓整份取代停頓數秒 */
function rangeOf({ parts }: Source, [start, end]: [number, number]): StaticRange | null {
  const at = (index: number) => parts.findLast((part) => part.start <= index)
  const from = at(start)
  const to = at(Math.max(start, end - 1))
  if (!from || !to) return null
  return new StaticRange({
    startContainer: from.node,
    startOffset: Math.min(start - from.start, from.node.data.length),
    endContainer: to.node,
    endOffset: Math.min(end - to.start, to.node.data.length),
  })
}

const LINE_MARKER = /^(?:#{1,6}(?=[ \t]|$)|[ \t]*(?:[-*+](?=[ \t]|$)|>))/gm

/** 標示公式，以及標題、清單與備註的記號 */
export function highlightDocument(root: HTMLElement) {
  if (!supported()) return
  const source = read(root)
  const codes = codeBlockRanges(source.text)
  const markers: [number, number][] = codes.flatMap((code) => code.fences)
  let next = 0
  for (const match of source.text.matchAll(LINE_MARKER)) {
    while (codes[next]?.end <= match.index) next++
    if (!codes[next] || match.index < codes[next].start) markers.push([match.index, match.index + match[0].length])
  }
  const set = (name: string, ranges: [number, number][]) =>
    CSS.highlights.set(name, new Highlight(...ranges.map((range) => rangeOf(source, range)).filter((range) => range !== null)))
  set(FORMULA, formulaRanges(source.text))
  set(MARKER, markers)
}

/** 以底色標示第 line 行（從 0 起算）並回傳它的範圍；null 為清除 */
export function markLine(root: HTMLElement, line: number | null): Range | null {
  if (!supported()) return null
  CSS.highlights.delete(NODE)
  if (line === null || line < 0) return null
  const source = read(root)
  let start = 0
  for (let i = 0; i < line; i++) start = source.text.indexOf('\n', start) + 1
  const end = source.text.indexOf('\n', start)
  const range = rangeOf(source, [start, end < 0 ? source.text.length : end])
  if (!range) return null
  CSS.highlights.set(NODE, new Highlight(range))
  const live = document.createRange()
  live.setStart(range.startContainer, range.startOffset)
  live.setEnd(range.endContainer, range.endOffset)
  return live
}

export function clearDocumentHighlight() {
  if (!supported()) return
  for (const name of [FORMULA, MARKER, NODE]) CSS.highlights.delete(name)
}
