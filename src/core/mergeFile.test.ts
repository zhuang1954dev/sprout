import { describe, expect, it } from 'vitest'
import { deleteTagType, GENERAL_TAG_STYLE, GENERAL_TAG_TYPE } from './tagTypes'
import { mergeCanvas, mergeFile, sameFile } from './mergeFile'
import { setNote } from './note'
import { addRelation, deleteRelation, relationsOf, updateRelation } from './relations'
import type { Canvas, MindFile } from './model'
import {
  addCanvas,
  addChild,
  createCanvas,
  createFile,
  deleteCanvas,
  deleteNode,
  moveNode,
  renameCanvas,
  renameFile,
  replaceCanvas,
  setLayout,
  setNodeWidth,
  updateContent,
} from './operations'

const text = (value: string) => [{ type: 'text' as const, text: value }]
const label = (file: Canvas, id: string) => {
  const segment = file.nodes[id]?.content[0]
  return segment?.type === 'text' ? segment.text : undefined
}

/** 每個非根節點都在父節點的 children 中，children 都指回父節點 */
function expectConsistent(file: Canvas) {
  for (const node of Object.values(file.nodes)) {
    for (const child of node.children) expect(file.nodes[child]?.parentId).toBe(node.id)
    if (node.id === file.rootId) expect(node.parentId).toBeNull()
    else expect(file.nodes[node.parentId!].children).toContain(node.id)
  }
}

/** 根 → X → Y，以及根 → Z */
function setup() {
  let file = createCanvas('畫布 1', '根', 100)
  const x = addChild(file, file.rootId, 100)
  const y = addChild(x.canvas, x.nodeId!, 100)
  const z = addChild(y.canvas, file.rootId, 100)
  file = updateContent(z.canvas, x.nodeId!, text('X'), 100)
  file = updateContent(file, y.nodeId!, text('Y'), 100)
  file = updateContent(file, z.nodeId!, text('Z'), 100)
  return { base: file, x: x.nodeId!, y: y.nodeId!, z: z.nodeId! }
}

describe('mergeCanvas', () => {
  it('兩邊改不同節點都保留', () => {
    const { base, x, z } = setup()
    const local = updateContent(base, x, text('X本機'), 200)
    const remote = updateContent(base, z, text('Z雲端'), 300)
    const merged = mergeCanvas(base, local, remote)
    expect([label(merged, x), label(merged, z)]).toEqual(['X本機', 'Z雲端'])
    expectConsistent(merged)
  })

  it('同一節點都改過取修改時間較晚者；只有一邊改過取那邊', () => {
    const { base, x } = setup()
    const early = updateContent(base, x, text('早'), 200)
    const late = updateContent(base, x, text('晚'), 300)
    expect(label(mergeCanvas(base, early, late), x)).toBe('晚')
    expect(label(mergeCanvas(base, late, early), x)).toBe('晚')
    expect(label(mergeCanvas(base, base, early), x)).toBe('早')
  })

  it('節點寬度隨節點合併：同一節點都改過取較晚者', () => {
    const { base, x } = setup()
    const local = setNodeWidth(base, [x], 120, 200)
    const remote = setNodeWidth(base, [x], 240, 300)
    expect(mergeCanvas(base, local, remote).nodes[x].width).toBe(240)
    expect(mergeCanvas(base, remote, local).nodes[x].width).toBe(240)
  })

  it('兩邊各自新增子節點都保留，順序依較晚的一邊再補上另一邊', () => {
    const { base } = setup()
    const a = addChild(base, base.rootId, 200)
    const local = updateContent(a.canvas, a.nodeId!, text('本機新'), 200)
    const b = addChild(base, base.rootId, 300)
    const remote = updateContent(b.canvas, b.nodeId!, text('雲端新'), 300)
    const merged = mergeCanvas(base, local, remote)
    expect(merged.nodes[merged.rootId].children.map((id) => label(merged, id))).toEqual(['X', 'Z', '雲端新', '本機新'])
    expectConsistent(merged)
  })

  it('一邊刪除、另一邊沒改：刪除', () => {
    const { base, x, y } = setup()
    const merged = mergeCanvas(base, base, deleteNode(base, x, 200))
    expect(merged.nodes[x]).toBeUndefined()
    expect(merged.nodes[y]).toBeUndefined()
    expectConsistent(merged)
  })

  it('一邊刪除、另一邊修改：保留修改的節點與它的祖先、子孫', () => {
    const { base, x, y } = setup()
    const deleted = deleteNode(base, x, 300)
    const editedChild = mergeCanvas(base, updateContent(base, y, text('Y改'), 200), deleted)
    expect([label(editedChild, x), label(editedChild, y)]).toEqual(['X', 'Y改'])
    expectConsistent(editedChild)
    const editedParent = mergeCanvas(base, deleted, updateContent(base, x, text('X改'), 200))
    expect([label(editedParent, x), label(editedParent, y)]).toEqual(['X改', 'Y'])
    expectConsistent(editedParent)
  })

  it('移動節點與另一邊的修改合併', () => {
    const { base, y, z } = setup()
    const local = moveNode(base, y, z, 0, 200)
    const remote = updateContent(base, y, text('Y改'), 300)
    const merged = mergeCanvas(base, local, remote)
    expect(label(merged, y)).toBe('Y改')
    expectConsistent(merged)
  })

  it('互相移到對方底下形成迴圈時，改掛在根節點下', () => {
    const { base, x, z } = setup()
    const merged = mergeCanvas(base, moveNode(base, x, z, 0, 200), moveNode(base, z, x, 0, 300))
    expect(Object.keys(merged.nodes)).toHaveLength(4)
    expectConsistent(merged)
  })

  it('畫布名稱與版面：只有一邊改過取那邊，都改過取較晚者', () => {
    const { base } = setup()
    const rename = (canvas: Canvas, title: string, now: number) => ({ ...canvas, title, updatedAt: now })
    const merged = mergeCanvas(base, rename(base, '本機名', 200), setLayout(base, 'logic', 300))
    expect([merged.title, merged.layout]).toEqual(['本機名', 'logic'])
    expect(mergeCanvas(base, rename(base, '早', 200), rename(base, '晚', 300)).title).toBe('晚')
  })

  it('沒有上次同步版本：兩邊節點都保留，同一節點取較晚者', () => {
    const { base, x } = setup()
    const merged = mergeCanvas(undefined, updateContent(base, x, text('晚'), 300), updateContent(base, x, text('早'), 200))
    expect(label(merged, x)).toBe('晚')
    expect(merged.updatedAt).toBe(300)
    expectConsistent(merged)
  })
})

describe('mergeFile', () => {
  /** 檔案含兩個畫布 */
  function twoCanvases() {
    const { file } = addCanvas(createFile('根', 100), '中心主題', 100)
    return file
  }
  const ids = (file: MindFile) => file.canvases.map((canvas) => canvas.id)

  it('兩邊都有的畫布逐一合併節點', () => {
    const base = twoCanvases()
    const [first, second] = base.canvases
    const local = replaceCanvas(base, updateContent(first, first.rootId, text('本機'), 200))
    const remote = replaceCanvas(base, updateContent(second, second.rootId, text('雲端'), 300))
    const merged = mergeFile(base, local, remote)
    expect(label(merged.canvases[0], first.rootId)).toBe('本機')
    expect(label(merged.canvases[1], second.rootId)).toBe('雲端')
  })

  it('兩邊各自新增的畫布都保留，雲端新增的補在後面', () => {
    const base = createFile('根', 100)
    const local = addCanvas(base, 'a', 200).file
    const remote = addCanvas(base, 'b', 300).file
    const merged = mergeFile(base, local, remote)
    expect(ids(merged)).toEqual([...ids(local), remote.canvases[1].id])
  })

  it('一邊刪除、另一邊沒改：刪除；另一邊改過：保留', () => {
    const base = twoCanvases()
    const second = base.canvases[1]
    const deleted = deleteCanvas(base, second.id, 200)
    expect(ids(mergeFile(base, deleted, base))).toEqual([base.canvases[0].id])
    const edited = renameCanvas(base, second.id, '改名', 300)
    expect(ids(mergeFile(base, deleted, edited))).toEqual(ids(base))
  })

  it('檔名：只有一邊改過取那邊，都改過取較晚者', () => {
    const base = createFile('根', 100)
    expect(mergeFile(base, renameFile(base, '本機名', 200), base).title).toBe('本機名')
    expect(mergeFile(base, renameFile(base, '早', 200), renameFile(base, '晚', 300)).title).toBe('晚')
  })
})


describe('sameFile', () => {
  it('不論欄位順序與 undefined 欄位', () => {
    const { base: canvas, x } = setup()
    const file: MindFile = { ...createFile('根', 100), canvases: [canvas] }
    const withNodes = (nodes: Canvas['nodes']): MindFile => ({ ...file, canvases: [{ ...canvas, nodes }] })
    const reordered = JSON.parse(JSON.stringify(withNodes(Object.fromEntries(Object.entries(canvas.nodes).reverse()))))
    expect(sameFile(file, reordered)).toBe(true)
    expect(sameFile(file, withNodes({ ...canvas.nodes, [x]: { ...canvas.nodes[x], style: { color: undefined } } }))).toBe(true)
    expect(sameFile(file, replaceCanvas(file, updateContent(canvas, x, text('改'), 200)))).toBe(false)
  })
})

describe('關聯線合併（#176）', () => {
  const link = (canvas: Canvas, from: string, to: string, now: number) => {
    const result = addRelation(canvas, from, to, now)
    return { canvas: result.canvas, id: result.relationId! }
  }

  it('兩邊各新增不同的線：都保留', () => {
    const { base, x, y, z } = setup()
    const local = link(base, x, z, 200)
    const remote = link(base, y, z, 300)
    const merged = mergeCanvas(base, local.canvas, remote.canvas)
    expect(Object.keys(relationsOf(merged)).sort()).toEqual([local.id, remote.id].sort())
  })

  it('兩邊都改同一條線：以修改時間較晚的為準', () => {
    const { base: start, x, z } = setup()
    const { canvas: base, id } = link(start, x, z, 150)
    const local = updateRelation(base, id, { label: '本機' }, 300)
    const remote = updateRelation(base, id, { sourceControl: { x: 1, y: 1 } }, 200)
    const merged = mergeCanvas(base, local, remote)
    expect(relationsOf(merged)[id]).toMatchObject({ label: '本機' })
    expect(relationsOf(merged)[id].sourceControl).toBeUndefined()
  })

  it('只有一邊改過：取改過的那邊', () => {
    const { base: start, x, z } = setup()
    const { canvas: base, id } = link(start, x, z, 150)
    const remote = updateRelation(base, id, { label: '雲端' }, 100)
    expect(relationsOf(mergeCanvas(base, base, remote))[id].label).toBe('雲端')
  })

  it('一邊刪除、一邊修改同一條線：保留修改的線；另一邊沒改過時刪除', () => {
    const { base: start, x, z } = setup()
    const { canvas: base, id } = link(start, x, z, 150)
    const deleted = deleteRelation(base, id, 200)
    const edited = updateRelation(base, id, { label: '改' }, 300)
    expect(relationsOf(mergeCanvas(base, deleted, edited))[id].label).toBe('改')
    expect(relationsOf(mergeCanvas(base, deleted, base))[id]).toBeUndefined()
  })

  it('一邊刪除節點 X、另一邊新增從 X 連出的線：X 仍被刪除，線也刪除', () => {
    const { base, x, z } = setup()
    const local = deleteNode(base, z, 200)
    const remote = link(base, x, z, 300)
    const merged = mergeCanvas(base, local, remote.canvas)
    expect(merged.nodes[z]).toBeUndefined()
    expect(relationsOf(merged)).toEqual({})
    expectConsistent(merged)
  })
})

describe('備註合併', () => {
  it('備註跟著節點與關聯線：只有一邊改過取那邊，都改過取較晚者', () => {
    let base = createCanvas('畫布 1', '根', 100)
    const a = addChild(base, base.rootId, 100)
    const b = addChild(a.canvas, base.rootId, 100)
    const r = addRelation(b.canvas, a.nodeId!, b.nodeId!, 100)
    base = r.canvas
    const local = setNote(setNote(base, { kind: 'node', id: a.nodeId! }, text('本機'), 200), { kind: 'relation', id: r.relationId! }, text('線本機'), 300)
    const remote = setNote(setNote(base, { kind: 'node', id: b.nodeId! }, text('雲端'), 200), { kind: 'relation', id: r.relationId! }, text('線雲端'), 250)
    const merged = mergeCanvas(base, local, remote)
    expect(merged.nodes[a.nodeId!].note).toEqual(text('本機'))
    expect(merged.nodes[b.nodeId!].note).toEqual(text('雲端'))
    expect(relationsOf(merged)[r.relationId!].note).toEqual(text('線本機'))
  })
})

describe('標籤清單合併', () => {
  const tag = (id: string, name: string, color: string, updatedAt: number) => ({ id, name, color, updatedAt })
  /** 根節點貼著 t1 的檔案 */
  function tagged() {
    const file = createFile('主題', 100)
    const canvas = file.canvases[0]
    const nodes = { ...canvas.nodes, [canvas.rootId]: { ...canvas.nodes[canvas.rootId], tags: ['t1'] } }
    return { ...replaceCanvas(file, { ...canvas, nodes }), tags: { t1: tag('t1', '待辦', '#e53e3e', 100) } } as MindFile
  }
  const withTags = (file: MindFile, tags: MindFile['tags'], at = 200): MindFile => ({ ...file, tags, updatedAt: at })
  const untag = (file: MindFile, at: number): MindFile => {
    const canvas = file.canvases[0]
    const root = { ...canvas.nodes[canvas.rootId], updatedAt: at }
    delete root.tags
    return replaceCanvas(file, { ...canvas, nodes: { ...canvas.nodes, [root.id]: root }, updatedAt: at })
  }

  it('兩邊各新增不同的標籤：都保留', () => {
    const base = tagged()
    const local = withTags(base, { ...base.tags, t2: tag('t2', '甲', '#3182ce', 200) })
    const remote = withTags(base, { ...base.tags, t3: tag('t3', '乙', '#38a169', 200) })
    expect(Object.keys(mergeFile(base, local, remote).tags!).sort()).toEqual(['t1', 't2', 't3'])
  })

  it('改名、改顏色：只有一邊改過取那邊，都改過取較晚者', () => {
    const base = tagged()
    const renamed = withTags(base, { t1: tag('t1', 'TODO', '#e53e3e', 300) })
    const recolored = withTags(base, { t1: tag('t1', '待辦', '#3182ce', 200) })
    expect(mergeFile(base, renamed, base).tags!.t1.name).toBe('TODO')
    expect(mergeFile(base, base, recolored).tags!.t1.color).toBe('#3182ce')
    expect(mergeFile(base, recolored, renamed).tags!.t1).toEqual(tag('t1', 'TODO', '#e53e3e', 300))
  })

  it('一邊刪除、另一邊仍在使用：保留標籤', () => {
    const base = tagged()
    const deleted = withTags(untag(base, 200), undefined)
    const remote = { ...base, updatedAt: 300 }
    expect(mergeFile(base, deleted, remote).tags?.t1).toBeUndefined()
    const reused = withTags(base, base.tags, 300)
    const canvas = reused.canvases[0]
    const root = { ...canvas.nodes[canvas.rootId], updatedAt: 300 }
    const stillUsed = replaceCanvas(reused, { ...canvas, nodes: { ...canvas.nodes, [root.id]: root }, updatedAt: 300 })
    const merged = mergeFile(base, deleted, stillUsed)
    expect(merged.tags?.t1).toEqual(base.tags!.t1)
    expect(merged.canvases[0].nodes[merged.canvases[0].rootId].tags).toEqual(['t1'])
  })

  it('兩邊都刪除時清單省略', () => {
    const base = tagged()
    const deleted = withTags(untag(base, 200), undefined)
    expect(mergeFile(base, deleted, deleted).tags).toBeUndefined()
  })
})

describe('標籤類型合併', () => {
  it('合併後所屬類型被刪除的標籤改用預設類型', () => {
    const base: MindFile = {
      ...createFile('主題', 100),
      tagTypes: {
        general: { ...GENERAL_TAG_TYPE },
        x: { id: 'x', name: '甲', style: GENERAL_TAG_STYLE, updatedAt: 100 },
      },
      tags: { t1: { id: 't1', name: '待辦', color: '#e53e3e', typeId: 'x', updatedAt: 100 } },
    }
    const deleted = deleteTagType(base, 'x', 200)
    const recolored = { ...base, tags: { t1: { ...base.tags!.t1, color: '#3182ce', updatedAt: 300 } }, updatedAt: 300 }
    const merged = mergeFile(base, deleted, recolored)
    expect(merged.tagTypes!.x).toBeUndefined()
    expect(merged.tags!.t1).toMatchObject({ color: '#3182ce' })
    expect(merged.tags!.t1.typeId).toBeUndefined()
  })
})
