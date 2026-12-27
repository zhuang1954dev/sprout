import { contentEquals } from './content'
import { parseInline } from './inlineMarks'
import type { Canvas, MindFile, Segment } from './model'
import { DEFAULT_CANVAS_TITLE, nextCanvasTitle } from './operations'

/** 新畫布的根節點文字 */
export const NEW_ROOT_TEXT = '中心主題'

/** 解析行內格式時代替公式的字元，避免公式中的 * 等字元被當成格式記號 */
const FORMULA_MARK = '\uE000'

const DEFAULT_TITLE = new RegExp(`^${DEFAULT_CANVAS_TITLE} \\d+$`)

/** 根節點內容對應的畫布名稱：第一行去掉行內格式記號，公式寫成 $latex$，圖片略過；沒有文字時為空字串 */
export function rootTitle(content: Segment[]): string {
  const formulas: string[] = []
  const text = content
    .map((segment) => {
      if (segment.type === 'text') return segment.text.replaceAll(FORMULA_MARK, '')
      if (segment.type === 'image') return ''
      const mark = segment.display ? '$$' : '$'
      formulas.push(`${mark}${segment.latex.replace(/\s+/g, ' ').trim()}${mark}`)
      return FORMULA_MARK
    })
    .join('')
  return parseInline(text.split('\n')[0])
    .map((leaf) => leaf.text)
    .join('')
    .replaceAll(FORMULA_MARK, () => formulas.shift()!)
    .trim()
}

/** 修改根節點前的畫布名稱與根節點內容 */
export interface TitleOrigin {
  title: string
  content: Segment[]
}

/** 根節點從 origin 改成 content 後的畫布名稱；手動改過的名稱不變。file 用來找未使用的「畫布 N」 */
function titleAfter(file: MindFile, canvasId: string, origin: TitleOrigin, content: Segment[]): string {
  const isDefault = DEFAULT_TITLE.test(origin.title)
  if (contentEquals(origin.content, content) || (!isDefault && origin.title !== rootTitle(origin.content))) return origin.title
  const title = rootTitle(content)
  if (title && title !== NEW_ROOT_TEXT) return title
  return isDefault ? origin.title : nextCanvasTitle({ ...file, canvases: file.canvases.filter((canvas) => canvas.id !== canvasId) })
}

/**
 * 根節點內容有修改時，畫布名稱跟著更新。before 為修改前的畫布；
 * origin 為進入編輯時的名稱與內容，編輯中逐步修改時都以它為基準
 */
export function followRootTitle(file: MindFile, before: Canvas, after: Canvas, origin?: TitleOrigin): Canvas {
  const from = before.nodes[before.rootId].content
  const to = after.nodes[after.rootId].content
  if (contentEquals(from, to)) return after
  const base = origin ?? { title: before.title, content: from }
  // 編輯期間名稱被改成別的（例如其他裝置改名）時不覆蓋
  if (before.title !== titleAfter(file, before.id, base, from)) return after
  const title = titleAfter(file, before.id, base, to)
  return title === after.title ? after : { ...after, title }
}
