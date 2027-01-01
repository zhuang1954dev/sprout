import { removeDanglingRelations } from './relations'
import { contentEquals, normalizeContent, textContent } from './content'
import { createId } from './id'
import { mergeStyle, parseNodeWidth } from './nodeStyle'
import type { Canvas, EditLock, Layout, MindFile, MindNode, NodeStyle, Segment } from './model'

export interface AddResult {
  canvas: Canvas
  nodeId: string | null
}

function newNode(parentId: string | null, content: Segment[], now: number): MindNode {
  return {
    id: createId(),
    parentId,
    children: [],
    content,
    collapsed: false,
    style: {},
    updatedAt: now,
  }
}

function withNodes(
  canvas: Canvas,
  nodes: Record<string, MindNode>,
  now: number,
): Canvas {
  return { ...canvas, nodes, updatedAt: now }
}

/** nodeId 是 ancestorId 本身或它的子孫 */
export function isDescendantOrSelf(canvas: Canvas, nodeId: string, ancestorId: string): boolean {
  let current: string | null = nodeId
  while (current !== null) {
    if (current === ancestorId) return true
    current = canvas.nodes[current]?.parentId ?? null
  }
  return false
}

function insertChild(
  canvas: Canvas,
  parentId: string,
  index: number,
  now: number,
): AddResult {
  const parent = canvas.nodes[parentId]
  const child = newNode(parentId, [], now)
  const children = [...parent.children]
  children.splice(index, 0, child.id)
  const nodes = {
    ...canvas.nodes,
    [parentId]: { ...parent, children, updatedAt: now },
    [child.id]: child,
  }
  return { canvas: withNodes(canvas, nodes, now), nodeId: child.id }
}

export const DEFAULT_CANVAS_TITLE = '畫布'

/** 新畫布：只有根節點，根節點文字為 rootText */
export function createCanvas(title: string, rootText: string, now: number = Date.now()): Canvas {
  const root = newNode(null, textContent(rootText), now)
  return { id: createId(), title, rootId: root.id, nodes: { [root.id]: root }, layout: 'mindmap', updatedAt: now }
}

/** 新檔案：一個畫布，檔名與根節點文字為 title */
export function createFile(title: string, now: number = Date.now()): MindFile {
  return {
    id: createId(),
    title,
    canvases: [createCanvas(`${DEFAULT_CANVAS_TITLE} 1`, title, now)],
    createdAt: now,
    updatedAt: now,
  }
}

export function findCanvas(file: MindFile, canvasId: string): Canvas | undefined {
  return file.canvases.find((canvas) => canvas.id === canvasId)
}

/** 以修改後的畫布取代同 ID 的畫布；畫布沒變時回傳原檔案 */
export function replaceCanvas(file: MindFile, canvas: Canvas): MindFile {
  const index = file.canvases.findIndex((c) => c.id === canvas.id)
  if (index === -1 || file.canvases[index] === canvas) return file
  const canvases = [...file.canvases]
  canvases[index] = canvas
  return { ...file, canvases, updatedAt: Math.max(file.updatedAt, canvas.updatedAt) }
}

/** 下一個預設畫布名稱：「畫布 N」，N 為未使用的最小正整數 */
export function nextCanvasTitle(file: MindFile): string {
  const used = new Set(file.canvases.map((canvas) => canvas.title))
  let n = 1
  while (used.has(`${DEFAULT_CANVAS_TITLE} ${n}`)) n++
  return `${DEFAULT_CANVAS_TITLE} ${n}`
}

/** 在最後新增畫布 */
export function addCanvas(
  file: MindFile,
  rootText: string,
  now: number = Date.now(),
): { file: MindFile; canvasId: string } {
  const canvas = createCanvas(nextCanvasTitle(file), rootText, now)
  return { file: { ...file, canvases: [...file.canvases, canvas], updatedAt: now }, canvasId: canvas.id }
}

export function renameCanvas(file: MindFile, canvasId: string, title: string, now: number = Date.now()): MindFile {
  const canvas = findCanvas(file, canvasId)
  if (!canvas || canvas.title === title) return file
  return replaceCanvas(file, { ...canvas, title, updatedAt: now })
}

/** 刪除畫布；最後一個畫布不能刪除 */
export function deleteCanvas(file: MindFile, canvasId: string, now: number = Date.now()): MindFile {
  if (file.canvases.length <= 1 || !findCanvas(file, canvasId)) return file
  return { ...file, canvases: file.canvases.filter((canvas) => canvas.id !== canvasId), updatedAt: now }
}

export function addChild(
  canvas: Canvas,
  parentId: string,
  now: number = Date.now(),
): AddResult {
  const parent = canvas.nodes[parentId]
  if (!parent) return { canvas, nodeId: null }
  return insertChild(canvas, parentId, parent.children.length, now)
}

export function addSibling(
  canvas: Canvas,
  nodeId: string,
  now: number = Date.now(),
): AddResult {
  const node = canvas.nodes[nodeId]
  if (!node || node.parentId === null) return { canvas, nodeId: null }
  const index = canvas.nodes[node.parentId].children.indexOf(nodeId) + 1
  return insertChild(canvas, node.parentId, index, now)
}

export function deleteNode(
  canvas: Canvas,
  nodeId: string,
  now: number = Date.now(),
): Canvas {
  const node = canvas.nodes[nodeId]
  if (!node || node.parentId === null) return canvas
  const nodes = { ...canvas.nodes }
  const stack = [nodeId]
  while (stack.length > 0) {
    const id = stack.pop()!
    stack.push(...nodes[id].children)
    delete nodes[id]
  }
  const parent = canvas.nodes[node.parentId]
  nodes[parent.id] = {
    ...parent,
    children: parent.children.filter((id) => id !== nodeId),
    updatedAt: now,
  }
  return removeDanglingRelations(withNodes(canvas, nodes, now), now)
}

export function updateContent(
  canvas: Canvas,
  nodeId: string,
  content: Segment[],
  now: number = Date.now(),
): Canvas {
  const node = canvas.nodes[nodeId]
  const next = normalizeContent(content)
  if (!node || contentEquals(node.content, next)) return canvas
  return withNodes(canvas, { ...canvas.nodes, [nodeId]: { ...node, content: next, updatedAt: now } }, now)
}

export function moveNode(
  canvas: Canvas,
  nodeId: string,
  newParentId: string,
  index: number,
  now: number = Date.now(),
): Canvas {
  const node = canvas.nodes[nodeId]
  const newParent = canvas.nodes[newParentId]
  if (!node || !newParent || node.parentId === null) return canvas
  if (isDescendantOrSelf(canvas, newParentId, nodeId)) return canvas

  const oldParent = canvas.nodes[node.parentId]
  const remaining = oldParent.children.filter((id) => id !== nodeId)
  const target = node.parentId === newParentId ? remaining : [...newParent.children]
  const clamped = Math.max(0, Math.min(index, target.length))
  if (node.parentId === newParentId && oldParent.children.indexOf(nodeId) === clamped) {
    return canvas
  }
  const children = [...target]
  children.splice(clamped, 0, nodeId)

  const nodes = { ...canvas.nodes }
  if (node.parentId !== newParentId) {
    nodes[oldParent.id] = { ...oldParent, children: remaining, updatedAt: now }
  }
  nodes[newParentId] = { ...newParent, children, updatedAt: now }
  nodes[nodeId] = { ...node, parentId: newParentId, updatedAt: now }
  return withNodes(canvas, nodes, now)
}

export function setCollapsed(
  canvas: Canvas,
  nodeId: string,
  collapsed: boolean,
  now: number = Date.now(),
): Canvas {
  const node = canvas.nodes[nodeId]
  if (!node || node.collapsed === collapsed) return canvas
  return withNodes(
    canvas,
    { ...canvas.nodes, [nodeId]: { ...node, collapsed, updatedAt: now } },
    now,
  )
}

/** 展開節點的所有上層節點，讓它可見 */
export function expandAncestors(canvas: Canvas, nodeId: string, now: number = Date.now()): Canvas {
  let result = canvas
  let parentId = canvas.nodes[nodeId]?.parentId ?? null
  while (parentId !== null) {
    result = setCollapsed(result, parentId, false, now)
    parentId = canvas.nodes[parentId].parentId
  }
  return result
}

/** 全部收合時的目標：非根節點且有子節點；全部展開時的目標：所有節點 */
function collapseTarget(node: MindNode, collapsed: boolean): boolean {
  return collapsed ? node.parentId !== null && node.children.length > 0 : false
}

export function canSetAllCollapsed(canvas: Canvas, collapsed: boolean): boolean {
  return Object.values(canvas.nodes).some((node) => node.collapsed !== collapseTarget(node, collapsed))
}

/** 全部收合（保留根節點與第一層）或全部展開 */
export function setAllCollapsed(canvas: Canvas, collapsed: boolean, now: number = Date.now()): Canvas {
  if (!canSetAllCollapsed(canvas, collapsed)) return canvas
  const nodes: Record<string, MindNode> = {}
  for (const node of Object.values(canvas.nodes)) {
    const target = collapseTarget(node, collapsed)
    nodes[node.id] = node.collapsed === target ? node : { ...node, collapsed: target, updatedAt: now }
  }
  return withNodes(canvas, nodes, now)
}

export function renameFile(file: MindFile, title: string, now: number = Date.now()): MindFile {
  if (file.title === title) return file
  return { ...file, title, updatedAt: now }
}

export function setLayout(canvas: Canvas, layout: Layout, now: number = Date.now()): Canvas {
  if (canvas.layout === layout) return canvas
  return { ...canvas, layout, updatedAt: now }
}

/** 設定畫布的「編輯時節點置中」；undefined 為跟著全域設定 */
export function setEditLock(canvas: Canvas, editLock: EditLock | undefined, now: number = Date.now()): Canvas {
  if (canvas.editLock === editLock) return canvas
  const { editLock: _before, ...rest } = canvas
  return { ...rest, ...(editLock && { editLock }), updatedAt: now }
}

/** 套用樣式；值為 undefined 的欄位還原為預設 */
/** 設定多個節點的固定寬度（width 為 undefined 時恢復自動寬度）；不存在或沒有變化的節點略過，都沒變時回傳原畫布 */
export function setNodeWidth(canvas: Canvas, nodeIds: readonly string[], width: number | undefined, now: number = Date.now()): Canvas {
  const value = parseNodeWidth(width)
  let nodes: Record<string, MindNode> | null = null
  for (const id of nodeIds) {
    const node = canvas.nodes[id]
    if (!node || node.width === value) continue
    const next = { ...node, updatedAt: now }
    if (value === undefined) delete next.width
    else next.width = value
    nodes ??= { ...canvas.nodes }
    nodes[id] = next
  }
  return nodes ? withNodes(canvas, nodes, now) : canvas
}

export function setStyle(
  canvas: Canvas,
  nodeId: string,
  patch: Partial<NodeStyle>,
  now: number = Date.now(),
): Canvas {
  const node = canvas.nodes[nodeId]
  if (!node) return canvas
  const style = mergeStyle(node.style, patch)
  if (style === node.style) return canvas
  return withNodes(
    canvas,
    { ...canvas.nodes, [nodeId]: { ...node, style, updatedAt: now } },
    now,
  )
}
