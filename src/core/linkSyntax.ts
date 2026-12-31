import type { LinkAt } from './inlineMarks'
import { linksIn } from './inlineMarks'
import type { TemplateFrame, TextEdit } from './latexInput'

/** 只跳脫解析需要的字元；[ 與 ( 不跳脫，避免 \[ \( 被當成公式 */
const LABEL_SPECIAL = /[\\*~`\]]/g
const LABEL_ESCAPED = /\\([\\*~`[\]()])/g

/** 範圍 [from, to] 所在的連結；游標剛好在連結前後邊界上不算 */
export function findLinkAt(text: string, from: number, to: number, isLink?: (target: string) => boolean): LinkAt | null {
  const found = linksIn(text, isLink).find(({ start, end }) => {
    const onEdge = from === to && (from === start || from === end)
    return from >= start && to <= end && !onEdge
  })
  return found ?? null
}

/** 內文中的連結語法，顯示文字與網址可以還沒填 */
const LINK_SOURCE = /\[(?:\\.|[^\]\\\n])*\]\([^()\n]*\)/g

/**
 * 插入 `[]()` 並依序填寫：沒有選取時游標在 [] 裡，選取一行內的文字時成為 `[文字]()`、游標在 () 裡；
 * 已經在連結語法裡時為 null
 */
export function insertUrlAt(text: string, from: number, to: number): { edit: TextEdit; frame: TemplateFrame } | null {
  if ([...text.matchAll(LINK_SOURCE)].some(({ 0: source, index }) => index < from && to < index + source.length)) return null
  const selected = text.slice(from, to)
  const label = /[\n\uFFFC]/.test(selected) ? '' : selected.trim()
  const start = label ? from + selected.indexOf(label) : to
  const slots = [start + 1, start + label.length + 3]
  return {
    edit: { from: start, to: start + label.length, insert: `[${label}]()`, caret: slots[label ? 1 : 0] },
    frame: { start, end: slots[1] + 1, slots, link: true },
  }
}

/** 名稱中的記號字元加跳脫，換行改為空白 */
export function escapeLinkLabel(label: string): string {
  return label.replace(/\s*\n\s*/g, ' ').replace(LABEL_SPECIAL, '\\$&')
}

export function unescapeLinkLabel(label: string): string {
  return label.replace(LABEL_ESCAPED, '$1')
}

/** 以編輯區的原文作為連結的名稱：保留粗體等記號，只跳脫會結束名稱的 ] 與會變成公式的 $（連結裡不能放公式） */
export function sourceLinkLabel(source: string): string {
  return source.trim().replace(/\\[^]|[\]$\\]/g, (char) => (char.length > 1 ? char : `\\${char}`))
}

/** 產生 [名稱](網址) */
export function formatLink(label: string, url: string): string {
  return `[${escapeLinkLabel(label.trim())}](${url})`
}

/** 連到畫布或畫布中的節點：canvas:<畫布 ID>，或 canvas:<畫布 ID>#<節點 ID> */
export interface CanvasTarget {
  canvasId: string
  nodeId?: string
}

const CANVAS_LINK = /^canvas:([^#\s()]+)(?:#([^#\s()]+))?$/
/** 文字中連結語法的網址部分是畫布連結 */
const CANVAS_LINK_IN_TEXT = /\]\(canvas:([^#\s()]+)(?:#([^#\s()]+))?\)/g

export function canvasLinkUrl({ canvasId, nodeId }: CanvasTarget): string {
  return nodeId ? `canvas:${canvasId}#${nodeId}` : `canvas:${canvasId}`
}

/** 解析畫布連結；不是畫布連結時回傳 null */
export function parseCanvasLink(url: string): CanvasTarget | null {
  const match = CANVAS_LINK.exec(url)
  if (!match) return null
  return match[2] ? { canvasId: match[1], nodeId: match[2] } : { canvasId: match[1] }
}

/** 把文字中畫布連結的 ID 換成新的；沒有對應的 ID 保留原樣 */
export function remapCanvasLinks(text: string, canvasIds: Map<string, string>, nodeIds: Map<string, string>): string {
  return text.replace(CANVAS_LINK_IN_TEXT, (_whole, canvasId: string, nodeId: string | undefined) => {
    const target = {
      canvasId: canvasIds.get(canvasId) ?? canvasId,
      ...(nodeId ? { nodeId: nodeIds.get(nodeId) ?? nodeId } : {}),
    }
    return `](${canvasLinkUrl(target)})`
  })
}

