import { describe, expect, it } from 'vitest'
import {
  setNodeWidth,
  addCanvas,
  addChild,
  addSibling,
  canSetAllCollapsed,
  createCanvas,
  createFile,
  deleteCanvas,
  deleteNode,
  expandAncestors,
  findCanvas,
  moveNode,
  renameCanvas,
  renameFile,
  replaceCanvas,
  setLayout,
  setStyle,
  setAllCollapsed,
  setCollapsed,
  updateContent,
} from './operations'
import type { Canvas } from './model'

const T0 = 1000
const T1 = 2000

function childrenOf(file: Canvas, id: string): string[] {
  return file.nodes[id].children
}

// root
// ├─ a
// │  └─ a1
// └─ b
function sample() {
  let file = createCanvas('畫布 1', '主題', T0)
  const root = file.rootId
  let r = addChild(file, root, T0)
  file = r.canvas
  const a = r.nodeId!
  r = addChild(file, root, T0)
  file = r.canvas
  const b = r.nodeId!
  r = addChild(file, a, T0)
  file = r.canvas
  const a1 = r.nodeId!
  return { file, root, a, b, a1 }
}

describe('createCanvas', () => {
  it('建立只有根節點的畫布', () => {
    const file = createCanvas('畫布 1', '主題', T0)
    const root = file.nodes[file.rootId]
    expect(file.title).toBe('畫布 1')
    expect(file.layout).toBe('mindmap')
    expect(file.updatedAt).toBe(T0)
    expect(root.content).toEqual([{ type: 'text', text: '主題' }])
    expect(root.parentId).toBeNull()
    expect(root.children).toEqual([])
    expect(root.collapsed).toBe(false)
    expect(root.style).toEqual({})
    expect(Object.keys(file.nodes)).toHaveLength(1)
  })

  it('每個畫布與節點有不同的 ID', () => {
    const f1 = createCanvas('畫布 1', 'x', T0)
    const f2 = createCanvas('畫布 1', 'x', T0)
    expect(f1.id).not.toBe(f2.id)
    expect(f1.rootId).not.toBe(f2.rootId)
    expect(f1.id).not.toBe(f1.rootId)
  })
})

describe('addChild', () => {
  it('在最後新增子節點並更新時間戳記', () => {
    const { file, root, a, b } = sample()
    const { canvas: next, nodeId } = addChild(file, root, T1)
    expect(childrenOf(next, root)).toEqual([a, b, nodeId])
    expect(next.nodes[nodeId!].parentId).toBe(root)
    expect(next.nodes[nodeId!].content).toEqual([])
    expect(next.nodes[nodeId!].updatedAt).toBe(T1)
    expect(next.nodes[root].updatedAt).toBe(T1)
    expect(next.updatedAt).toBe(T1)
  })

  it('不修改原檔案', () => {
    const { file, root } = sample()
    const before = structuredClone(file)
    addChild(file, root, T1)
    expect(file).toEqual(before)
  })

  it('父節點不存在時回傳原檔案', () => {
    const { file } = sample()
    expect(addChild(file, 'missing', T1)).toEqual({ canvas: file, nodeId: null })
  })
})

describe('addSibling', () => {
  it('新增在指定節點的下一個位置', () => {
    const { file, root, a, b } = sample()
    const { canvas: next, nodeId } = addSibling(file, a, T1)
    expect(childrenOf(next, root)).toEqual([a, nodeId, b])
    expect(next.nodes[nodeId!].parentId).toBe(root)
  })

  it('根節點不能新增同層節點', () => {
    const { file, root } = sample()
    const result = addSibling(file, root, T1)
    expect(result.canvas).toBe(file)
    expect(result.nodeId).toBeNull()
  })

  it('節點不存在時回傳原檔案', () => {
    const { file } = sample()
    expect(addSibling(file, 'missing', T1).canvas).toBe(file)
  })
})

describe('deleteNode', () => {
  it('刪除節點與整個子樹', () => {
    const { file, root, a, b, a1 } = sample()
    const next = deleteNode(file, a, T1)
    expect(childrenOf(next, root)).toEqual([b])
    expect(next.nodes[a]).toBeUndefined()
    expect(next.nodes[a1]).toBeUndefined()
    expect(next.nodes[root].updatedAt).toBe(T1)
    expect(next.updatedAt).toBe(T1)
  })

  it('根節點不能刪除', () => {
    const { file, root } = sample()
    expect(deleteNode(file, root, T1)).toBe(file)
  })

  it('節點不存在時回傳原檔案', () => {
    const { file } = sample()
    expect(deleteNode(file, 'missing', T1)).toBe(file)
  })
})

describe('setNodeWidth', () => {
  it('設定多個節點的固定寬度，更新時間戳記；undefined 恢復自動寬度', () => {
    const { file, a, b } = sample()
    const next = setNodeWidth(file, [a, b], 200, T1)
    expect([next.nodes[a].width, next.nodes[b].width]).toEqual([200, 200])
    expect(next.nodes[a].updatedAt).toBe(T1)
    const reset = setNodeWidth(next, [a], undefined, T1)
    expect('width' in reset.nodes[a]).toBe(false)
    expect(reset.nodes[b].width).toBe(200)
  })

  it('沒有變化、節點不存在或寬度不合法時回傳原畫布', () => {
    const { file, a } = sample()
    expect(setNodeWidth(file, [a], undefined, T1)).toBe(file)
    expect(setNodeWidth(file, ['missing'], 100, T1)).toBe(file)
    expect(setNodeWidth(file, [a], Number.NaN, T1)).toBe(file)
  })
})

describe('updateContent', () => {
  const formula = { type: 'formula', latex: 'x^2' } as const

  it('修改內容並正規化，更新時間戳記', () => {
    const { file, a } = sample()
    const next = updateContent(
      file,
      a,
      [{ type: 'text', text: '面積' }, { type: 'text', text: ' ' }, formula, { type: 'text', text: '' }],
      T1,
    )
    expect(next.nodes[a].content).toEqual([{ type: 'text', text: '面積 ' }, formula])
    expect(next.nodes[a].updatedAt).toBe(T1)
    expect(next.updatedAt).toBe(T1)
  })

  it('內容相同時回傳原檔案', () => {
    const { file, a } = sample()
    expect(updateContent(file, a, [{ type: 'text', text: '' }], T1)).toBe(file)
    const next = updateContent(file, a, [formula], T1)
    expect(updateContent(next, a, [{ ...formula }], T1)).toBe(next)
  })

  it('節點不存在時回傳原檔案', () => {
    const { file } = sample()
    expect(updateContent(file, 'missing', [formula], T1)).toBe(file)
  })
})

describe('moveNode', () => {
  it('移到其他父節點的指定位置', () => {
    const { file, root, a, b, a1 } = sample()
    const next = moveNode(file, b, a, 0, T1)
    expect(childrenOf(next, root)).toEqual([a])
    expect(childrenOf(next, a)).toEqual([b, a1])
    expect(next.nodes[b].parentId).toBe(a)
    expect(next.nodes[b].updatedAt).toBe(T1)
    expect(next.nodes[root].updatedAt).toBe(T1)
    expect(next.nodes[a].updatedAt).toBe(T1)
  })

  it('同一父節點內調整順序', () => {
    const { file, root, a, b } = sample()
    const next = moveNode(file, a, root, 1, T1)
    expect(childrenOf(next, root)).toEqual([b, a])
  })

  it('位置超出範圍時放在最後', () => {
    const { file, root, a, b } = sample()
    const next = moveNode(file, a, root, 99, T1)
    expect(childrenOf(next, root)).toEqual([b, a])
  })

  it('位置不變時回傳原檔案', () => {
    const { file, root, a } = sample()
    expect(moveNode(file, a, root, 0, T1)).toBe(file)
  })

  it('根節點不能移動', () => {
    const { file, root, a } = sample()
    expect(moveNode(file, root, a, 0, T1)).toBe(file)
  })

  it('不能移到自己底下', () => {
    const { file, a } = sample()
    expect(moveNode(file, a, a, 0, T1)).toBe(file)
  })

  it('不能移到自己的子孫底下', () => {
    const { file, a, a1 } = sample()
    expect(moveNode(file, a, a1, 0, T1)).toBe(file)
  })

  it('節點或目標不存在時回傳原檔案', () => {
    const { file, root, a } = sample()
    expect(moveNode(file, 'missing', root, 0, T1)).toBe(file)
    expect(moveNode(file, a, 'missing', 0, T1)).toBe(file)
  })
})

describe('setCollapsed', () => {
  it('收合與展開', () => {
    const { file, a } = sample()
    const collapsed = setCollapsed(file, a, true, T1)
    expect(collapsed.nodes[a].collapsed).toBe(true)
    expect(collapsed.nodes[a].updatedAt).toBe(T1)
    expect(setCollapsed(collapsed, a, false, T1).nodes[a].collapsed).toBe(false)
  })

  it('狀態相同時回傳原檔案', () => {
    const { file, a } = sample()
    expect(setCollapsed(file, a, false, T1)).toBe(file)
  })

  it('節點不存在時回傳原檔案', () => {
    const { file } = sample()
    expect(setCollapsed(file, 'missing', true, T1)).toBe(file)
  })
})

describe('setAllCollapsed', () => {
  // root ─ a ─ a1 ─ a1x、root ─ b
  function deep() {
    const s = sample()
    const r = addChild(s.file, s.a1, T0)
    return { ...s, file: r.canvas, a1x: r.nodeId! }
  }

  it('全部收合：非根節點且有子節點者收合，根節點與葉節點不變', () => {
    const { file, root, a, b, a1, a1x } = deep()
    const next = setAllCollapsed(file, true, T1)
    expect(next.nodes[a].collapsed).toBe(true)
    expect(next.nodes[a1].collapsed).toBe(true)
    expect(next.nodes[root].collapsed).toBe(false)
    expect(next.nodes[b].collapsed).toBe(false)
    expect(next.nodes[a1x].collapsed).toBe(false)
    expect(next.updatedAt).toBe(T1)
  })

  it('全部展開：所有節點取消收合', () => {
    const { file, a, a1 } = deep()
    const next = setAllCollapsed(setAllCollapsed(file, true, T1), false, T1)
    expect(next.nodes[a].collapsed).toBe(false)
    expect(next.nodes[a1].collapsed).toBe(false)
  })

  it('只更新有變動節點的時間戳記', () => {
    const { file, a, b, a1 } = deep()
    const before = setCollapsed(file, a, true, T0)
    const next = setAllCollapsed(before, true, T1)
    expect(next.nodes[a]).toBe(before.nodes[a])
    expect(next.nodes[b]).toBe(before.nodes[b])
    expect(next.nodes[a1].updatedAt).toBe(T1)
  })

  it('沒有變動時回傳原檔案', () => {
    const { file } = deep()
    expect(setAllCollapsed(file, false, T1)).toBe(file)
    const collapsed = setAllCollapsed(file, true, T1)
    expect(setAllCollapsed(collapsed, true, T1)).toBe(collapsed)
  })

  it('canSetAllCollapsed 判斷是否有節點會改變', () => {
    const { file } = deep()
    expect(canSetAllCollapsed(file, false)).toBe(false)
    expect(canSetAllCollapsed(file, true)).toBe(true)
    const collapsed = setAllCollapsed(file, true, T1)
    expect(canSetAllCollapsed(collapsed, true)).toBe(false)
    expect(canSetAllCollapsed(collapsed, false)).toBe(true)
  })
})

describe('createFile', () => {
  it('建立含一個畫布的檔案，畫布根節點文字為檔名', () => {
    const file = createFile('主題', T0)
    expect(file.title).toBe('主題')
    expect(file.createdAt).toBe(T0)
    expect(file.updatedAt).toBe(T0)
    expect(file.canvases).toHaveLength(1)
    const [canvas] = file.canvases
    expect(canvas.title).toBe('畫布 1')
    expect(canvas.nodes[canvas.rootId].content).toEqual([{ type: 'text', text: '主題' }])
  })
})

describe('renameFile', () => {
  it('修改標題並更新時間戳記，畫布不變', () => {
    const file = createFile('主題', T0)
    const next = renameFile(file, '新標題', T1)
    expect(next.title).toBe('新標題')
    expect(next.updatedAt).toBe(T1)
    expect(next.canvases).toBe(file.canvases)
  })

  it('標題相同時回傳原檔案', () => {
    const file = createFile('主題', T0)
    expect(renameFile(file, '主題', T1)).toBe(file)
  })
})

describe('畫布操作', () => {
  it('addCanvas 加在最後，名稱為未使用的最小編號', () => {
    const file = createFile('主題', T0)
    const { file: next, canvasId } = addCanvas(file, '中心主題', T1)
    expect(next.canvases.map((c) => c.title)).toEqual(['畫布 1', '畫布 2'])
    expect(next.canvases[1].id).toBe(canvasId)
    expect(next.updatedAt).toBe(T1)
    const renamed = renameCanvas(next, file.canvases[0].id, '架構', T1)
    expect(addCanvas(renamed, 'x', T1).file.canvases[2].title).toBe('畫布 1')
  })

  it('renameCanvas 只改該畫布；名稱相同或畫布不存在時回傳原檔案', () => {
    const { file } = addCanvas(createFile('主題', T0), 'x', T0)
    const [first, second] = file.canvases
    const next = renameCanvas(file, second.id, '架構', T1)
    expect(next.canvases[1].title).toBe('架構')
    expect(next.canvases[1].updatedAt).toBe(T1)
    expect(next.canvases[0]).toBe(first)
    expect(next.updatedAt).toBe(T1)
    expect(renameCanvas(file, second.id, second.title, T1)).toBe(file)
    expect(renameCanvas(file, 'missing', 'x', T1)).toBe(file)
  })

  it('deleteCanvas 刪除畫布；最後一個或不存在時回傳原檔案', () => {
    const { file } = addCanvas(createFile('主題', T0), 'x', T0)
    const next = deleteCanvas(file, file.canvases[0].id, T1)
    expect(next.canvases.map((c) => c.id)).toEqual([file.canvases[1].id])
    expect(next.updatedAt).toBe(T1)
    expect(deleteCanvas(next, next.canvases[0].id, T1)).toBe(next)
    expect(deleteCanvas(file, 'missing', T1)).toBe(file)
  })

  it('replaceCanvas 以同 ID 的畫布取代，檔案時間取較晚者', () => {
    const file = createFile('主題', T0)
    const canvas = setLayout(file.canvases[0], 'logic', T1)
    const next = replaceCanvas(file, canvas)
    expect(next.canvases[0]).toBe(canvas)
    expect(next.updatedAt).toBe(T1)
    expect(replaceCanvas(file, file.canvases[0])).toBe(file)
    expect(findCanvas(next, canvas.id)).toBe(canvas)
  })
})

describe('setLayout', () => {
  it('切換版面並更新時間戳記', () => {
    const { file } = sample()
    const next = setLayout(file, 'logic', T1)
    expect(next.layout).toBe('logic')
    expect(next.updatedAt).toBe(T1)
  })

  it('版面相同時回傳原檔案', () => {
    const { file } = sample()
    expect(setLayout(file, 'mindmap', T1)).toBe(file)
  })
})

describe('setStyle', () => {
  it('套用樣式並更新時間戳記，保留其他欄位', () => {
    const { file, a } = sample()
    const colored = setStyle(file, a, { background: '#fed7d7' }, T1)
    const next = setStyle(colored, a, { fontSize: 20, shape: 'ellipse' }, T1)
    expect(next.nodes[a].style).toEqual({ background: '#fed7d7', fontSize: 20, shape: 'ellipse' })
    expect(next.nodes[a].updatedAt).toBe(T1)
    expect(next.updatedAt).toBe(T1)
  })

  it('值為 undefined 時移除該欄位', () => {
    const { file, a } = sample()
    const colored = setStyle(file, a, { color: '#e53e3e', fontSize: 16 }, T1)
    expect(setStyle(colored, a, { color: undefined }, T1).nodes[a].style).toEqual({ fontSize: 16 })
  })

  it('沒有變化或節點不存在時回傳原檔案', () => {
    const { file, a } = sample()
    const colored = setStyle(file, a, { color: '#e53e3e' }, T1)
    expect(setStyle(colored, a, { color: '#e53e3e' }, T1)).toBe(colored)
    expect(setStyle(file, a, { color: undefined }, T1)).toBe(file)
    expect(setStyle(file, 'missing', { color: '#e53e3e' }, T1)).toBe(file)
  })
})

describe('expandAncestors', () => {
  it('展開所有收合的上層節點；都沒收合時回傳原畫布', () => {
    const { file, root, a, a1 } = sample()
    const collapsed = setCollapsed(setCollapsed(file, a, true, T0), root, true, T0)
    const next = expandAncestors(collapsed, a1, T1)
    expect(next.nodes[a].collapsed).toBe(false)
    expect(next.nodes[root].collapsed).toBe(false)
    expect(expandAncestors(file, a1, T1)).toBe(file)
    expect(expandAncestors(file, 'missing', T1)).toBe(file)
  })
})

