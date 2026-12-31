import { canvasLinkUrl, parseCanvasLink } from '../core/linkSyntax'
import type { Canvas, MindFile } from '../core/model'
import { exportFileName } from './fileName'
import type { DocImage, MarkdownDoc } from './markdownDoc'
import { toMarkdownDoc } from './markdownDoc'

const EXTENSIONS: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/gif': 'gif',
  'image/webp': 'webp',
  'image/svg+xml': 'svg',
}

/** 圖片檔的副檔名；不認得的類型用 png */
export const imageExtension = (type: string): string => EXTENSIONS[type] ?? 'png'

/** 一個畫布的 Markdown 檔 */
export interface CanvasDoc {
  canvasId: string
  fileName: string
  text: string
}

export interface MarkdownExport {
  docs: CanvasDoc[]
  /** 所有畫布共用的圖片（images/ 資料夾，編號不重複） */
  images: DocImage[]
}

const CANVAS_LINK_TARGET = /\]\((canvas:[^)\s]+)\)/g
const PATH_LINK_TARGET = /\]\((<[^>\n]+>|[^)\s]+)\)/g
const ANCHOR_TAG = /[ \t]*<a id="[^"]*"><\/a>/g

/** 每個畫布的檔名：畫布名稱.md，同名時加上編號 */
export function canvasFileNames(file: MindFile): Map<string, string> {
  const used = new Set<string>()
  const names = new Map<string, string>()
  for (const canvas of file.canvases) {
    const base = exportFileName(canvas.title, 'md').slice(0, -'.md'.length)
    let name = `${base}.md`
    for (let n = 2; used.has(name); n++) name = `${base} ${n}.md`
    used.add(name)
    names.set(canvas.id, name)
  }
  return names
}

/** 檔案中被畫布連結指到的節點 */
export function linkedNodeIds(file: MindFile): Set<string> {
  const ids = new Set<string>()
  for (const canvas of file.canvases) {
    for (const node of Object.values(canvas.nodes)) {
      for (const segment of [...node.content, ...(node.note ?? [])]) {
        if (segment.type !== 'text') continue
        for (const match of segment.text.matchAll(CANVAS_LINK_TARGET)) {
          const nodeId = parseCanvasLink(match[1])?.nodeId
          if (nodeId) ids.add(nodeId)
        }
      }
    }
  }
  return ids
}

/** 連結網址：路徑含空白或括號時用 <> 包住 */
function destination(path: string): string {
  return /[\s()<>]/.test(path) ? `<${path}>` : path
}

/** 畫布連結改為相對路徑：畫布.md 或 畫布.md#節點 ID；畫布已刪除的保留原樣 */
function toPathLinks(text: string, names: Map<string, string>): string {
  return text.replace(CANVAS_LINK_TARGET, (whole, url: string) => {
    const target = parseCanvasLink(url)
    const name = target && names.get(target.canvasId)
    if (!name) return whole
    return `](${destination(target.nodeId ? `${name}#${target.nodeId}` : name)})`
  })
}

/** 全部畫布各自轉成 Markdown；畫布連結轉為相對路徑，被連結的節點加上 <a id> 錨點 */
export function toMarkdownExport(file: MindFile, extensionOf?: (assetId: string) => string): MarkdownExport {
  const names = canvasFileNames(file)
  const anchors = linkedNodeIds(file)
  const images: DocImage[] = []
  const docs = file.canvases.map((canvas) => ({
    canvasId: canvas.id,
    fileName: names.get(canvas.id)!,
    text: canvasDoc(file, canvas, { extensionOf, images, anchors, names }).text,
  }))
  return { docs, images }
}

interface CanvasDocOptions {
  extensionOf?: (assetId: string) => string
  images?: DocImage[]
  anchors: ReadonlySet<string>
  names: Map<string, string>
}

const canvasDoc = (file: MindFile, canvas: Canvas, { names, ...options }: CanvasDocOptions): MarkdownDoc =>
  toMarkdownDoc(canvas, { ...options, tags: file.tags, rewriteText: (text) => toPathLinks(text, names) })

/** 一個畫布的 Markdown；格式同 toMarkdownExport，圖片從 1 開始編號 */
export function toCanvasMarkdown(file: MindFile, canvas: Canvas, extensionOf?: (assetId: string) => string): MarkdownDoc {
  return canvasDoc(file, canvas, { extensionOf, anchors: linkedNodeIds(file), names: canvasFileNames(file) })
}

/** 節點的第一行在 toCanvasMarkdown 的第幾行（從 0 起算）；節點不存在時為 -1 */
export function nodeLineOf(file: MindFile, canvas: Canvas, nodeId: string): number {
  const { text } = canvasDoc(file, canvas, { anchors: new Set([nodeId]), names: canvasFileNames(file) })
  return text.split('\n').findIndex((line) => line.includes(`<a id="${nodeId}"></a>`))
}

/** 相對路徑（畫布.md 或 畫布.md#節點 ID）對應的畫布連結；不是這個檔案的畫布時為 null */
function canvasUrlReader(file: MindFile): (path: string) => string | null {
  const canvasOf = new Map([...canvasFileNames(file)].map(([canvasId, name]) => [name, canvasId]))
  return (path) => {
    const hash = path.indexOf('#')
    const canvasId = canvasOf.get(hash === -1 ? path : path.slice(0, hash))
    return canvasId ? canvasLinkUrl({ canvasId, nodeId: hash === -1 ? undefined : path.slice(hash + 1) }) : null
  }
}

export const canvasUrlOf = (path: string, file: MindFile): string | null => canvasUrlReader(file)(path)

/** 編輯後套用前：相對路徑連結還原為畫布連結，並移除 <a id> 錨點 */
export function restoreCanvasLinks(text: string, file: MindFile): string {
  const urlOf = canvasUrlReader(file)
  return text.replace(ANCHOR_TAG, '').replace(PATH_LINK_TARGET, (whole, raw: string) => {
    const url = urlOf(raw.startsWith('<') ? raw.slice(1, -1) : raw)
    return url ? `](${url})` : whole
  })
}
