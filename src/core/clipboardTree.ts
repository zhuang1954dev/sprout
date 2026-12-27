import { closesFence, openFence } from './codeBlock'
import { isNoteField, isSegment, normalizeContent } from './content'
import { createId } from './id'
import type { Canvas, MindNode, NodeStyle, Segment, Tag } from './model'
import { normalizeNote } from './note'
import type { NoteDisplay } from './noteDisplay'
import { parseNoteDisplay } from './noteDisplay'
import { parseNodeWidth, parseNoteStyle, sanitizeStyle } from './nodeStyle'
import type { RelationBody } from './relations'
import { parseRelationBody, relationsOf } from './relations'
import type { ClipTag } from './tags'
import { clipTagIds, clipTagsOf } from './tags'

/** 複製出來的分支（不含 ID） */
export interface ClipNode {
  content: Segment[]
  style: NodeStyle
  collapsed: boolean
  children: ClipNode[]
  /** 備註；沒有時省略 */
  note?: Segment[]
  /** 備註的類型 ID；無類型時省略 */
  noteType?: string
  /** 備註的展開狀態；收起時省略 */
  noteDisplay?: NoteDisplay
  /** 備註自己的樣式；沒有時省略 */
  noteStyle?: NodeStyle
  /** 標籤（依名稱對應）；沒有時省略 */
  tags?: ClipTag[]
  /** 固定寬度；自動寬度時省略 */
  width?: number
  /** 原本的節點 ID，只用來對應同一次複製中的關聯線兩端 */
  ref?: string
}

/** 隨分支複製的關聯線：兩端以 ClipNode 的 ref 表示 */
export interface ClipRelation extends RelationBody {
  sourceRef: string
  targetRef: string
  note?: Segment[]
  noteType?: string
  noteDisplay?: NoteDisplay
  noteStyle?: NodeStyle
}

/** 本工具剪貼簿格式：節點分支或編輯中選取的內容 */
export type ClipPayload =
  | { kind: 'nodes'; fileId: string; trees: ClipNode[]; relations?: ClipRelation[] }
  | { kind: 'content'; fileId: string; content: Segment[] }

/** 複製分支；tags 為檔案的標籤清單，用來帶入節點標籤的名稱與顏色；typeName 回傳標籤所屬類型的名稱 */
export function extractTree(canvas: Canvas, nodeId: string, tags?: Record<string, Tag>, typeName?: (tag: Tag) => string): ClipNode | null {
  const clip = (id: string): ClipNode | null => {
    const node = canvas.nodes[id]
    if (!node) return null
    const clip: ClipNode = { content: node.content, style: node.style, collapsed: node.collapsed, children: [], ref: id }
    if (node.note) clip.note = node.note
    if (node.note && node.noteType) clip.noteType = node.noteType
    if (node.note && node.noteDisplay) clip.noteDisplay = node.noteDisplay
    if (node.note && node.noteStyle) clip.noteStyle = node.noteStyle
    const clipTags = clipTagsOf(tags, node, typeName)
    if (clipTags.length > 0) clip.tags = clipTags
    if (node.width !== undefined) clip.width = node.width
    return clip
  }
  const root = clip(nodeId)
  if (!root) return null
  const seen = new Set([nodeId])
  const stack: [string, ClipNode][] = [[nodeId, root]]
  while (stack.length > 0) {
    const [id, tree] = stack.pop()!
    for (const childId of canvas.nodes[id].children) {
      if (seen.has(childId)) continue
      seen.add(childId)
      const child = clip(childId)
      tree.children.push(child!)
      if (child) stack.push([childId, child])
    }
  }
  return root
}

/** 兩端都在分支內的關聯線 */
export function extractRelations(canvas: Canvas, trees: ClipNode[]): ClipRelation[] {
  const refs = new Set<string>()
  const stack = [...trees]
  while (stack.length > 0) {
    const tree = stack.pop()!
    if (tree.ref) refs.add(tree.ref)
    stack.push(...tree.children)
  }
  return Object.values(relationsOf(canvas))
    .filter((relation) => refs.has(relation.sourceId) && refs.has(relation.targetId))
    .map(({ sourceId, targetId, sourceControl, targetControl, label, labelPosition, style, note, noteType, noteDisplay, noteStyle }) => ({
      sourceRef: sourceId,
      targetRef: targetId,
      label,
      style,
      ...(sourceControl && { sourceControl }),
      ...(targetControl && { targetControl }),
      ...(labelPosition !== undefined && { labelPosition }),
      ...(note && { note }),
      ...(note && noteType && { noteType }),
      ...(note && noteDisplay && { noteDisplay }),
      ...(note && noteStyle && { noteStyle }),
    }))
}

/** 分支中所有節點的標籤（依出現順序） */
export function collectTags(trees: ClipNode[]): ClipTag[] {
  const tags: ClipTag[] = []
  const stack = [...trees].reverse()
  while (stack.length > 0) {
    const tree = stack.pop()!
    tags.push(...(tree.tags ?? []))
    for (let i = tree.children.length - 1; i >= 0; i--) stack.push(tree.children[i])
  }
  return tags
}

/** 貼上的備註類型：有備註且類型在 noteTypeIds 中才保留，其餘為無類型；展開狀態與樣式只保留合法值 */
function keptNoteType(
  note: Segment[] | undefined,
  clip: { noteType?: unknown; noteDisplay?: unknown; noteStyle?: unknown },
  noteTypeIds: ReadonlySet<string>,
): { noteType?: string; noteDisplay?: NoteDisplay; noteStyle?: NodeStyle } {
  if (!note) return {}
  const { noteType } = clip
  const noteDisplay = parseNoteDisplay(clip.noteDisplay)
  const noteStyle = parseNoteStyle(clip.noteStyle)
  return {
    ...(typeof noteType === 'string' && noteTypeIds.has(noteType) && { noteType }),
    ...(noteDisplay && { noteDisplay }),
    ...(noteStyle && { noteStyle }),
  }
}

/**
 * 把分支加到 parentId 最後面（展開 parent），回傳新檔案與新增的頂層節點 ID；
 * 兩端都在貼上內容中的關聯線改連到新節點；標籤以 tagIdOf 依名稱轉為 ID；
 * 備註類型不在 noteTypeIds（帳號的類型清單）中時改為無類型
 */
export function insertTrees(
  canvas: Canvas,
  parentId: string,
  trees: ClipNode[],
  now: number = Date.now(),
  relations: ClipRelation[] = [],
  tagIdOf: (name: string) => string | undefined = () => undefined,
  noteTypeIds: ReadonlySet<string> = new Set(),
): { canvas: Canvas; ids: string[] } {
  const parent = canvas.nodes[parentId]
  if (!parent || trees.length === 0) return { canvas, ids: [] }
  const nodes = { ...canvas.nodes }
  const refs = new Map<string, string>()
  const ids: string[] = []
  const stack = trees.map((tree) => ({ tree, parentId, siblings: ids })).reverse()
  while (stack.length > 0) {
    const { tree, parentId: parent, siblings } = stack.pop()!
    const id = createId()
    const node: MindNode = {
      id,
      parentId: parent,
      children: [],
      content: normalizeContent(tree.content),
      collapsed: tree.collapsed && tree.children.length > 0,
      style: sanitizeStyle(tree.style),
      updatedAt: now,
    }
    const note = tree.note && normalizeNote(tree.note)
    if (note) node.note = note
    Object.assign(node, keptNoteType(note, tree, noteTypeIds))
    const tags = clipTagIds(tree.tags, tagIdOf)
    if (tags.length > 0) node.tags = tags
    const width = parseNodeWidth(tree.width)
    if (width !== undefined) node.width = width
    nodes[id] = node
    if (tree.ref !== undefined && !refs.has(tree.ref)) refs.set(tree.ref, id)
    siblings.push(id)
    for (let i = tree.children.length - 1; i >= 0; i--) {
      stack.push({ tree: tree.children[i], parentId: id, siblings: node.children })
    }
  }
  nodes[parentId] = { ...parent, collapsed: false, children: [...parent.children, ...ids], updatedAt: now }
  const added = relations.flatMap((clip) => {
    const sourceId = refs.get(clip.sourceRef)
    const targetId = refs.get(clip.targetRef)
    if (!sourceId || !targetId || sourceId === targetId) return []
    const body = parseRelationBody(clip)
    if (!body) return []
    const note = clip.note && normalizeNote(clip.note)
    return [{ ...body, ...(note && { note }), ...keptNoteType(note, clip, noteTypeIds), id: createId(), sourceId, targetId, updatedAt: now }]
  })
  const next: Canvas = { ...canvas, nodes, updatedAt: now }
  if (added.length > 0) next.relations = { ...relationsOf(canvas), ...Object.fromEntries(added.map((r) => [r.id, r])) }
  return { canvas: next, ids }
}

function splitLines(content: Segment[]): Segment[][] {
  const lines: Segment[][] = [[]]
  for (const segment of content) {
    if (segment.type !== 'text') {
      lines[lines.length - 1].push(segment)
      continue
    }
    segment.text.split(/\r?\n/).forEach((part, index) => {
      if (index > 0) lines.push([])
      if (part) lines[lines.length - 1].push({ type: 'text', text: part })
    })
  }
  return lines
}

function indentOf(text: string): number {
  let width = 0
  for (const c of text) {
    if (c === '\t') width += 4
    else if (c === ' ' || c === '　') width += 1
    else break
  }
  return width
}

const lineText = (line: Segment[]) => line.map((segment) => (segment.type === 'text' ? segment.text : '\uFFFC')).join('')

/** 去掉行首最多 count 個空白或 tab */
function stripIndent(line: Segment[], count: number): Segment[] {
  const [first, ...rest] = line
  if (first?.type !== 'text') return line
  let at = 0
  while (at < count && at < first.text.length && (first.text[at] === ' ' || first.text[at] === '\t')) at++
  return [{ type: 'text', text: first.text.slice(at) }, ...rest]
}

/**
 * 內容依行轉成分支：每行一個節點，縮排較深的行成為上一行的子節點，空行略過；
 * 程式碼區塊（``` 或 ~~~ 到結尾記號，沒有結尾時到最後）整段成為一個節點，各行去掉開頭記號行的縮排
 */
export function outlineTrees(content: Segment[]): ClipNode[] {
  const roots: ClipNode[] = []
  const stack: { indent: number; node: ClipNode }[] = []
  const lines = splitLines(content)
  for (let index = 0; index < lines.length; index++) {
    const line = lines[index]
    const first = line[0]
    const indent = first?.type === 'text' ? indentOf(first.text) : 0
    const fence = openFence(lineText(line).trimStart())
    if (fence) {
      const raw = lineText(line)
      const width = raw.length - raw.trimStart().length
      let close = index + 1
      while (close < lines.length && !closesFence(lineText(lines[close]).trimStart(), fence)) close++
      const block = lines.slice(index, Math.min(close, lines.length - 1) + 1).map((part) => stripIndent(part, width))
      const joined = block.flatMap((part, i): Segment[] => (i === 0 ? part : [{ type: 'text', text: '\n' }, ...part]))
      const node: ClipNode = { content: normalizeContent(joined), style: {}, collapsed: false, children: [] }
      while (stack.length > 0 && stack[stack.length - 1].indent >= indent) stack.pop()
      if (stack.length > 0) stack[stack.length - 1].node.children.push(node)
      else roots.push(node)
      stack.push({ indent, node })
      index = close
      continue
    }
    const trimmed = normalizeContent(
      line.map((segment, i) => {
        if (segment.type !== 'text') return segment
        let text = segment.text
        if (i === 0) text = text.trimStart()
        if (i === line.length - 1) text = text.trimEnd()
        return { type: 'text', text }
      }),
    )
    if (trimmed.length === 0) continue
    const node: ClipNode = { content: trimmed, style: {}, collapsed: false, children: [] }
    while (stack.length > 0 && stack[stack.length - 1].indent >= indent) stack.pop()
    if (stack.length > 0) stack[stack.length - 1].node.children.push(node)
    else roots.push(node)
    stack.push({ indent, node })
  }
  return roots
}

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null

function isClipRelation(value: unknown): value is ClipRelation {
  return (
    isObject(value) &&
    typeof value.sourceRef === 'string' &&
    typeof value.targetRef === 'string' &&
    isNoteField(value.note) &&
    parseRelationBody(value) !== null
  )
}

const isClipTags = (value: unknown) =>
  value === undefined ||
  (Array.isArray(value) &&
    value.every(
      (tag) =>
        isObject(tag) &&
        typeof tag.name === 'string' &&
        (tag.color === undefined || typeof tag.color === 'string') &&
        (tag.type === undefined || typeof tag.type === 'string'),
    ))

function isClipNode(value: unknown): value is ClipNode {
  const stack = [value]
  while (stack.length > 0) {
    const item = stack.pop()
    if (
      !isObject(item) ||
      !Array.isArray(item.content) ||
      !item.content.every(isSegment) ||
      !isObject(item.style) ||
      typeof item.collapsed !== 'boolean' ||
      !Array.isArray(item.children) ||
      !isNoteField(item.note) ||
      !isClipTags(item.tags) ||
      (item.ref !== undefined && typeof item.ref !== 'string')
    ) {
      return false
    }
    for (const child of item.children) stack.push(child)
  }
  return true
}

export function encodePayload(payload: ClipPayload): string {
  return JSON.stringify({ app: 'sprout', version: 1, ...payload })
}

/** 解析本工具剪貼簿格式；格式不符時回傳 null */
export function decodePayload(json: string): ClipPayload | null {
  let value: unknown
  try {
    value = JSON.parse(json)
  } catch {
    return null
  }
  if (!isObject(value) || value.app !== 'sprout' || value.version !== 1 || typeof value.fileId !== 'string') {
    return null
  }
  if (value.kind === 'nodes' && Array.isArray(value.trees) && value.trees.every(isClipNode)) {
    const relations = Array.isArray(value.relations) ? value.relations.filter(isClipRelation) : []
    return { kind: 'nodes', fileId: value.fileId, trees: value.trees, ...(relations.length > 0 && { relations }) }
  }
  if (value.kind === 'content' && Array.isArray(value.content) && value.content.every(isSegment)) {
    return { kind: 'content', fileId: value.fileId, content: value.content }
  }
  return null
}
