import type { ClipNode, ClipPayload, ClipRelation } from '../core/clipboardTree'
import { decodePayload, encodePayload, outlineTrees } from '../core/clipboardTree'
import { normalizeContent } from '../core/content'
import type { Segment } from '../core/model'
import { parseFormulaText } from '../core/plainTextFormula'
import { hasMarkdownHeading, parseMarkdownDoc } from '../export/markdownDoc'
import type { LoadImage } from './imageUrl'

const TEX = 'annotation[encoding="application/x-tex"]'
const BLOCK = /^(P|DIV|LI|H[1-6]|TR|BLOCKQUOTE|PRE|UL|OL|TABLE|SECTION|ARTICLE)$/
const PAYLOAD_ATTR = 'data-sprout'

/** 剪貼簿內容（文字、HTML、圖片） */
export interface ClipData {
  text: string
  html: string
  image?: Blob
}

export interface ImageIo {
  load: LoadImage
  save: (blob: Blob) => Promise<string>
}

function escapeHtml(text: string): string {
  return text.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)
}

/** 本工具格式嵌在 HTML 屬性中，其他 App 只看到大綱文字 */
export function payloadHtml(payload: ClipPayload, text: string): string {
  const lines = text.split('\n').map((line) => `<div>${escapeHtml(line) || '<br>'}</div>`)
  return `<div ${PAYLOAD_ATTR}="${escapeHtml(encodePayload(payload))}">${lines.join('')}</div>`
}

export function readPayload(html: string): ClipPayload | null {
  if (!html.includes(PAYLOAD_ATTR)) return null
  const doc = new DOMParser().parseFromString(html, 'text/html')
  const json = doc.querySelector(`[${PAYLOAD_ATTR}]`)?.getAttribute(PAYLOAD_ATTR)
  return json ? decodePayload(json) : null
}

/** 網頁上的區塊公式：KaTeX 的 .katex-display、MathML 的 display="block"、MathJax 的 display="true" */
const isDisplayMath = (node: Element) =>
  node.closest('.katex-display, mjx-container[display="true"]') !== null || node.getAttribute('display') === 'block'

/** 網頁 HTML：有 application/x-tex 標註的公式還原為公式（區塊公式還原為區塊公式），其餘只取文字 */
function htmlSegments(html: string): Segment[] {
  const doc = new DOMParser().parseFromString(html, 'text/html')
  const segments: Segment[] = []
  let buffer = ''
  const flush = () => {
    segments.push(...parseFormulaText(buffer, true))
    buffer = ''
  }
  const newline = () => {
    if (buffer && !buffer.endsWith('\n')) buffer += '\n'
  }
  const walk = (node: Node) => {
    if (node.nodeType === Node.TEXT_NODE) {
      buffer += (node.textContent ?? '').replace(/[ \t\r\n]+/g, ' ')
      return
    }
    if (!(node instanceof Element) || /^(SCRIPT|STYLE)$/.test(node.tagName)) return
    if (node.classList.contains('katex') || node.tagName.toUpperCase() === 'MATH') {
      const latex = node.querySelector(TEX)?.textContent?.trim()
      if (latex) {
        flush()
        segments.push(isDisplayMath(node) ? { type: 'formula', latex, display: true } : { type: 'formula', latex })
        return
      }
    }
    if (node.tagName === 'BR') {
      buffer += '\n'
      return
    }
    const block = BLOCK.test(node.tagName)
    if (block) newline()
    node.childNodes.forEach(walk)
    if (block) newline()
  }
  doc.body.childNodes.forEach(walk)
  flush()
  const result = normalizeContent(segments)
  const first = result[0]
  if (first?.type === 'text') first.text = first.text.trimStart()
  const last = result[result.length - 1]
  if (last?.type === 'text') last.text = last.text.trimEnd()
  return normalizeContent(result)
}

const formulaCount = (content: Segment[]) => content.filter((segment) => segment.type === 'formula').length

/**
 * 外部文字轉內容：網頁有公式標註時用網頁公式；純文字辨識出的公式比網頁多時改用純文字
 * （例：AI 聊天畫面複製時，網頁中的 \[...\] 只剩中括號，純文字仍是 \[...\]）
 */
export function textSegments(html: string, text: string): Segment[] {
  const plain = parseFormulaText(text, true)
  if (!html.includes('application/x-tex')) return plain
  const web = htmlSegments(html)
  return formulaCount(plain) > formulaCount(web) ? plain : web
}

/** 外部文字轉為分支：有 # 標題行時照 Markdown 套用規則，否則每行一個節點、依縮排成為子節點 */
export function plainTextTrees(html: string, text: string): ClipNode[] {
  if (hasMarkdownHeading(text)) {
    const tree = parseMarkdownDoc(text, [])
    return tree ? [tree] : []
  }
  return outlineTrees(textSegments(html, text))
}

/** 來自其他檔案的圖片複製到目前檔案（刪除來源檔案時不受影響） */
async function localizeContent(content: Segment[], copyAsset: (id: string) => Promise<string | null>) {
  const result: Segment[] = []
  for (const segment of content) {
    if (segment.type !== 'image') {
      result.push(segment)
      continue
    }
    const assetId = await copyAsset(segment.assetId)
    if (assetId) result.push({ ...segment, assetId })
  }
  return result
}

function assetCopier(fromFileId: string, toFileId: string, io: ImageIo) {
  const copied = new Map<string, string | null>()
  return async (id: string) => {
    if (fromFileId === toFileId) return id
    if (!copied.has(id)) {
      const blob = await io.load(id)
      copied.set(id, blob ? await io.save(blob) : null)
    }
    return copied.get(id)!
  }
}

export async function localizeTrees(payload: ClipPayload, fileId: string, io: ImageIo): Promise<ClipNode[]> {
  const copy = assetCopier(payload.fileId, fileId, io)
  const walk = async (root: ClipNode): Promise<ClipNode> => {
    const stack: { tree: ClipNode; children: ClipNode[] }[] = [{ tree: root, children: [] }]
    let result = root
    while (stack.length > 0) {
      const frame = stack[stack.length - 1]
      if (frame.children.length < frame.tree.children.length) {
        stack.push({ tree: frame.tree.children[frame.children.length], children: [] })
        continue
      }
      stack.pop()
      const done: ClipNode = { ...frame.tree, content: await localizeContent(frame.tree.content, copy), children: frame.children }
      if (frame.tree.note) done.note = await localizeContent(frame.tree.note, copy)
      if (stack.length > 0) stack[stack.length - 1].children.push(done)
      else result = done
    }
    return result
  }
  if (payload.kind === 'content') {
    return [{ content: await localizeContent(payload.content, copy), style: {}, collapsed: false, children: [] }]
  }
  const trees: ClipNode[] = []
  for (const tree of payload.trees) trees.push(await walk(tree))
  return trees
}

/** 關聯線備註中的圖片複製到目前檔案 */
export async function localizeRelations(payload: ClipPayload, fileId: string, io: ImageIo): Promise<ClipRelation[]> {
  if (payload.kind !== 'nodes' || !payload.relations) return []
  const copy = assetCopier(payload.fileId, fileId, io)
  const result: ClipRelation[] = []
  for (const relation of payload.relations) {
    result.push(relation.note ? { ...relation, note: await localizeContent(relation.note, copy) } : relation)
  }
  return result
}

/** 貼到編輯器：分支依序展開，每個節點一行 */
export async function localizePayloadContent(payload: ClipPayload, fileId: string, io: ImageIo): Promise<Segment[]> {
  const lines: Segment[][] = []
  const stack = (await localizeTrees(payload, fileId, io)).reverse()
  while (stack.length > 0) {
    const tree = stack.pop()!
    lines.push(tree.content)
    for (let i = tree.children.length - 1; i >= 0; i--) stack.push(tree.children[i])
  }
  return normalizeContent(lines.flatMap((line, i) => (i === 0 ? line : [{ type: 'text', text: '\n' }, ...line])))
}

export async function writeClipboard(data: ClipData): Promise<void> {
  if (typeof ClipboardItem !== 'undefined' && navigator.clipboard?.write) {
    await navigator.clipboard.write([
      new ClipboardItem({
        'text/plain': new Blob([data.text], { type: 'text/plain' }),
        'text/html': new Blob([data.html], { type: 'text/html' }),
      }),
    ])
    return
  }
  await navigator.clipboard.writeText(data.text)
}

export async function readClipboard(): Promise<ClipData> {
  const data: ClipData = { text: '', html: '' }
  if (!navigator.clipboard?.read) {
    data.text = await navigator.clipboard.readText()
    return data
  }
  for (const item of await navigator.clipboard.read()) {
    const imageType = item.types.find((type) => type.startsWith('image/'))
    if (imageType && !data.image) data.image = await item.getType(imageType)
    if (item.types.includes('text/html') && !data.html) data.html = await (await item.getType('text/html')).text()
    if (item.types.includes('text/plain') && !data.text) data.text = await (await item.getType('text/plain')).text()
  }
  return data
}
