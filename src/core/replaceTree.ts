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

/**
 * 以新的節點樹取代整個檔案。根節點沿用原根節點；其他節點先對應同層級、同內容的舊節點，
 * 再對應同位置的舊節點，沿用其 ID、樣式與收合狀態；對應不到的為新節點。
 * 兩端節點都還在的關聯線保留，其餘刪除。標籤以新節點樹為準，以 tagIdOf 依名稱轉為 ID；
 * 新節點的 ID 由 newId 依位置（例如 0/1/2）產生。沒有變化時回傳原檔案
 */
export function replaceTree(
  canvas: Canvas,
  root: ClipNode,
  now: number = Date.now(),
  tagIdOf: (name: string) => string | undefined = () => undefined,
  newId: (path: string) => string = () => createId(),
): Canvas {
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
    const key = keyOf(depth, node)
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
    const content = normalizeContent(tree.content)
    const note = tree.note && normalizeNote(tree.note)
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
