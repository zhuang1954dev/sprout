import type { ClipNode } from './clipboardTree'
import { contentEquals, normalizeContent } from './content'
import { createId } from './id'
import type { Canvas, MindNode } from './model'
import { noteEquals, normalizeNote } from './note'
import { removeDanglingRelations } from './relations'
import { clipTagIds } from './tags'

interface Placed {
  tree: ClipNode
  depth: number
  /** 從根節點起的位置，例如 0/1/2 */
  path: string
}

function flatten(root: ClipNode): Placed[] {
  const result: Placed[] = []
  const stack: Placed[] = [{ tree: root, depth: 0, path: '0' }]
  while (stack.length > 0) {
    const item = stack.pop()!
    result.push(item)
    const { tree, depth, path } = item
    for (let i = tree.children.length - 1; i >= 0; i--) {
      stack.push({ tree: tree.children[i], depth: depth + 1, path: `${path}/${i}` })
    }
  }
  return result
}

const keyOf = (depth: number, node: Pick<ClipNode, 'content'>) =>
  `${depth}\u0000${JSON.stringify(normalizeContent(node.content))}`

/** 節點樹 source 依位置對應到 canvas 的節點；子節點數量不同時，其下的節點不對應 */
function sourcesOf(canvas: Canvas, source: ClipNode): Map<string, ClipNode> {
  const result = new Map<string, ClipNode>()
  const stack: [string, ClipNode][] = [[canvas.rootId, source]]
  while (stack.length > 0) {
    const [id, tree] = stack.pop()!
    if (result.has(id)) continue
    result.set(id, tree)
    const { children } = canvas.nodes[id]
    if (children.length === tree.children.length) children.forEach((child, i) => stack.push([child, tree.children[i]]))
  }
  return result
}

/**
 * 以新的節點樹取代整個檔案。根節點沿用原根節點；其他節點先對應同層級、同內容的舊節點，
 * 再對應同位置的舊節點，沿用其 ID、樣式與收合狀態；對應不到的為新節點。
 * 兩端節點都還在的關聯線保留，其餘刪除。標籤以新節點樹為準，以 tagIdOf 依名稱轉為 ID；
 * 新節點的 ID 由 newId 依位置（例如 0/1/2）產生。沒有變化時回傳原檔案。
 * source 為原檔案轉成節點樹的結果（例如寫成 Markdown 再轉回，節點中的空行會不見）：
 * 內容或備註和它相同時，表示沒有改到，維持原檔案的內容
 */
export function replaceTree(
  canvas: Canvas,
  root: ClipNode,
  now: number = Date.now(),
  tagIdOf: (name: string) => string | undefined = () => undefined,
  newId: (path: string) => string = () => createId(),
  source?: ClipNode,
): Canvas {
  const sources = source ? sourcesOf(canvas, source) : new Map<string, ClipNode>()
  const oldPlaced = new Map<string, { node: MindNode; depth: number }>()
  const byKey = new Map<string, MindNode[]>()
  const seen = new Set<string>()
  const oldStack = [{ id: canvas.rootId, depth: 0, path: '0' }]
  while (oldStack.length > 0) {
    const { id, depth, path } = oldStack.pop()!
    if (seen.has(id)) continue
    seen.add(id)
    const node = canvas.nodes[id]
    oldPlaced.set(path, { node, depth })
    const key = keyOf(depth, sources.get(id) ?? node)
    byKey.set(key, [...(byKey.get(key) ?? []), node])
    for (let i = node.children.length - 1; i >= 0; i--) {
      oldStack.push({ id: node.children[i], depth: depth + 1, path: `${path}/${i}` })
    }
  }

  const placed = flatten(root)
  const matched = new Map<Placed, MindNode>()
  const used = new Set<string>([canvas.rootId])
  matched.set(placed[0], canvas.nodes[canvas.rootId])
  for (const item of placed.slice(1)) {
    const candidate = byKey.get(keyOf(item.depth, item.tree))?.find((node) => !used.has(node.id))
    if (candidate) {
      matched.set(item, candidate)
      used.add(candidate.id)
    }
  }
  for (const item of placed.slice(1)) {
    if (matched.has(item)) continue
    const same = oldPlaced.get(item.path)?.node
    if (same && !used.has(same.id)) {
      matched.set(item, same)
      used.add(same.id)
    }
  }

  const ids = new Map<ClipNode, string>(placed.map((item) => [item.tree, matched.get(item)?.id ?? newId(item.path)]))
  const nodes: Record<string, MindNode> = {}
  let changed = Object.keys(canvas.nodes).length !== placed.length
  const buildStack: { tree: ClipNode; parentId: string | null }[] = [{ tree: root, parentId: null }]
  while (buildStack.length > 0) {
    const { tree, parentId } = buildStack.pop()!
    const id = ids.get(tree)!
    const old = canvas.nodes[id]
    const children = tree.children.map((child) => ids.get(child)!)
    const from = sources.get(id)
    const parsed = normalizeContent(tree.content)
    const parsedNote = tree.note && normalizeNote(tree.note)
    const content = old && from && contentEquals(normalizeContent(from.content), parsed) ? old.content : parsed
    const note = old && from && noteEquals(from.note && normalizeNote(from.note), parsedNote) ? old.note : parsedNote
    const collapsed = (old?.collapsed ?? false) && children.length > 0
    const tags = clipTagIds(tree.tags, tagIdOf)
    const same =
      old !== undefined &&
      old.parentId === parentId &&
      old.collapsed === collapsed &&
      old.children.length === children.length &&
      old.children.every((child, i) => child === children[i]) &&
      contentEquals(old.content, content) &&
      noteEquals(old.note, note) &&
      (old.tags ?? []).join() === tags.join()
    if (!same) changed = true
    nodes[id] = same
      ? old
      : {
          id,
          parentId,
          children,
          content,
          collapsed,
          style: { ...(old?.style ?? {}) },
          ...(note && { note }),
          ...(note && old?.noteType && { noteType: old.noteType }),
          ...(note && old?.noteDisplay && { noteDisplay: old.noteDisplay }),
          ...(note && old?.noteStyle && { noteStyle: old.noteStyle }),
          ...(tags.length > 0 && { tags }),
          updatedAt: now,
        }
    for (let i = tree.children.length - 1; i >= 0; i--) buildStack.push({ tree: tree.children[i], parentId: id })
  }
  // 兩端節點都還在的關聯線保留，其餘刪除
  return changed ? removeDanglingRelations({ ...canvas, nodes, updatedAt: now }, now) : canvas
}
