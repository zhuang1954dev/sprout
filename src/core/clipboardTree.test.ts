import { describe, expect, it } from 'vitest'
import type { ClipNode, ClipPayload } from './clipboardTree'
import { collectTags, decodePayload, encodePayload, extractRelations, extractTree, insertTrees, outlineTrees } from './clipboardTree'
import { addRelation, relationsOf, updateRelation } from './relations'
import type { Canvas, Segment } from './model'
import { setNote, setNoteType } from './note'
import { addChild, createCanvas, setNodeWidth, setStyle, updateContent } from './operations'

const T0 = 1000
const T1 = 2000
const text = (t: string): Segment => ({ type: 'text', text: t })
const formula: Segment = { type: 'formula', latex: 'x^2' }
const image: Segment = { type: 'image', assetId: 'img1', width: 100, height: 50 }
const leaf = (content: Segment[], children: ClipNode[] = []): ClipNode => ({
  content,
  style: {},
  collapsed: false,
  children,
})

function sample() {
  const file = createCanvas('畫布 1', '根', T0)
  const { canvas: f1, nodeId: a } = addChild(file, file.rootId, T0)
  const { canvas: f2, nodeId: b } = addChild(f1, a!, T0)
  const f3 = updateContent(updateContent(f2, a!, [text('A '), formula], T0), b!, [image], T0)
  return { file: setStyle(f3, a!, { color: '#e53e3e' }, T0), a: a!, b: b! }
}

/** 去掉 ref，只比對內容與結構 */
const stripRefs = (tree: ClipNode): ClipNode => {
  const { ref: _ref, ...rest } = tree
  return { ...rest, children: tree.children.map(stripRefs) }
}

/** n 層單線節點鏈（#140） */
function chain(n: number) {
  const canvas = createCanvas('畫布 1', 'n0', 0)
  let parent = canvas.nodes[canvas.rootId]
  for (let i = 1; i < n; i++) {
    const child = { ...parent, id: `n${i}`, parentId: parent.id, children: [], content: [{ type: 'text' as const, text: `n${i}` }] }
    parent.children = [child.id]
    canvas.nodes[child.id] = child
    parent = child
  }
  return { canvas, last: parent.id }
}

/** n 層單線分支（#140） */
function chainTree(n: number): ClipNode {
  let tree = leaf([text(`${n - 1}`)])
  for (let i = n - 2; i >= 0; i--) tree = leaf([text(`${i}`)], [tree])
  return tree
}

function depthOf(tree: ClipNode): number {
  let depth = 1
  while (tree.children.length > 0) {
    tree = tree.children[0]
    depth++
  }
  return depth
}

/** 根 → a → b，b 的子節點又指回 a（不合法的循環資料） */
function cyclic(): Canvas {
  let canvas: Canvas = createCanvas('畫布 1', '主題', 0)
  const a = addChild(canvas, canvas.rootId, 0)
  const b = addChild(a.canvas, a.nodeId!, 0)
  canvas = b.canvas
  const bNode = canvas.nodes[b.nodeId!]
  return { ...canvas, nodes: { ...canvas.nodes, [bNode.id]: { ...bNode, children: [a.nodeId!] } } }
}

describe('clipboardTree', () => {
  it('extractTree 取出整個分支', () => {
    const { file, a, b } = sample()
    expect(extractTree(file, a)).toEqual({
      content: [text('A '), formula],
      style: { color: '#e53e3e' },
      collapsed: false,
      children: [{ ...leaf([image]), ref: b }],
      ref: a,
    })
    expect(extractTree(file, 'missing')).toBeNull()
  })

  it('insertTrees 以新 ID 加到最後並展開父節點', () => {
    const { file, a } = sample()
    const tree = extractTree(file, a)!
    const { canvas: next, ids } = insertTrees(file, file.rootId, [tree, leaf([text('C')])], T1)
    const root = next.nodes[next.rootId]
    expect(root.children).toEqual([a, ...ids])
    expect(ids).toHaveLength(2)
    expect(ids[0]).not.toBe(a)
    const copy = next.nodes[ids[0]]
    expect(copy.content).toEqual(tree.content)
    expect(copy.style).toEqual({ color: '#e53e3e' })
    expect(next.nodes[copy.children[0]]).toMatchObject({ parentId: ids[0], content: [image], updatedAt: T1 })
    expect(stripRefs(extractTree(next, ids[0])!)).toEqual(stripRefs(tree))
  })

  it('複製分支帶上兩端都在分支內的關聯線，貼上後改連到新節點', () => {
    const { file, a, b } = sample()
    const inside = addRelation(file, a, b, T0)
    const outside = addRelation(inside.canvas, file.rootId, b, T0)
    const styled = updateRelation(outside.canvas, inside.relationId!, { label: '依據', sourceControl: { x: 1, y: 2 }, style: { arrow: 'both' } }, T0)
    const tree = extractTree(styled, a)!
    const relations = extractRelations(styled, [tree])
    expect(relations).toEqual([{ sourceRef: a, targetRef: b, label: '依據', sourceControl: { x: 1, y: 2 }, style: { arrow: 'both' } }])
    const { canvas: next, ids } = insertTrees(styled, styled.rootId, [tree], T1, relations)
    const copy = next.nodes[ids[0]]
    const added = Object.values(relationsOf(next)).filter((r) => r.sourceId === ids[0])
    expect(added).toHaveLength(1)
    expect(added[0]).toMatchObject({ targetId: copy.children[0], label: '依據', style: { arrow: 'both' }, updatedAt: T1 })
    expect(Object.keys(relationsOf(next))).toHaveLength(3)
  })

  it('貼上時兩端不在貼上內容中、或樣式不合法的關聯線：前者略過，後者捨棄不合法的欄位', () => {
    const { file, a } = sample()
    const tree = extractTree(file, a)!
    const { canvas: next, ids } = insertTrees(file, file.rootId, [tree], T1, [
      { sourceRef: a, targetRef: 'elsewhere', label: '', style: {} },
      { sourceRef: a, targetRef: tree.children[0].ref!, label: 'x', style: { color: 'red;', arrow: 'none' } },
    ])
    const relations = Object.values(relationsOf(next))
    expect(relations).toHaveLength(1)
    expect(relations[0]).toMatchObject({ sourceId: ids[0], style: { arrow: 'none' } })
    expect(relations[0].style.color).toBeUndefined()
  })

  it('decodePayload 只保留格式正確的關聯線', () => {
    const json = JSON.stringify({
      app: 'sprout',
      version: 1,
      kind: 'nodes',
      fileId: 'f',
      trees: [leaf([text('A')])],
      relations: [{ sourceRef: 'a', targetRef: 'b', label: 'ok', style: {} }, { sourceRef: 1, targetRef: 'b', label: 'bad', style: {} }],
    })
    const payload = decodePayload(json)
    expect(payload?.kind === 'nodes' && payload.relations).toEqual([{ sourceRef: 'a', targetRef: 'b', label: 'ok', style: {} }])
  })

  it('insertTrees 捨棄不合法的樣式值', () => {
    const { file } = sample()
    const tree = { ...leaf([text('x')]), style: { background: 'url(https://example.com/t)', color: '#e53e3e' } }
    const { canvas: next, ids } = insertTrees(file, file.rootId, [tree], T1)
    expect(next.nodes[ids[0]].style).toEqual({ color: '#e53e3e' })
  })

  it('insertTrees 沒有分支或父節點不存在時回傳原檔案', () => {
    const { file } = sample()
    expect(insertTrees(file, file.rootId, [], T1).canvas).toBe(file)
    expect(insertTrees(file, 'missing', [leaf([text('x')])], T1).canvas).toBe(file)
  })

  it('outlineTrees 每行一個節點，縮排成為子節點，空行略過', () => {
    const trees = outlineTrees([text('甲\n  乙 '), formula, text('\n    丙\n\n  丁\n戊')])
    expect(trees).toEqual([
      leaf([text('甲')], [leaf([text('乙 '), formula], [leaf([text('丙')])]), leaf([text('丁')])]),
      leaf([text('戊')]),
    ])
  })

  it('outlineTrees tab 與空白縮排都可以', () => {
    expect(outlineTrees([text('a\n\tb\n        c')])).toEqual([leaf([text('a')], [leaf([text('b')], [leaf([text('c')])])])])
  })

  it('encodePayload／decodePayload 來回一致，格式不符回傳 null', () => {
    const nodes: ClipPayload = { kind: 'nodes', fileId: 'f1', trees: [leaf([text('a'), formula, image])] }
    const content: ClipPayload = { kind: 'content', fileId: 'f1', content: [formula] }
    expect(decodePayload(encodePayload(nodes))).toEqual(nodes)
    expect(decodePayload(encodePayload(content))).toEqual(content)
    expect(decodePayload('not json')).toBeNull()
    expect(decodePayload('{"app":"other","version":1}')).toBeNull()
    expect(decodePayload(JSON.stringify({ app: 'sprout', version: 1, kind: 'content', fileId: 'f', content: [{ type: 'x' }] }))).toBeNull()
  })

  it('10000 層的分支也能取出（#140）', () => {
    const { canvas } = chain(10000)
    expect(depthOf(extractTree(canvas, canvas.rootId)!)).toBe(10000)
  })

  it('10000 層的分支也能貼上（#140）', () => {
    const canvas = createCanvas('畫布 1', '根', T0)
    const { canvas: next, ids } = insertTrees(canvas, canvas.rootId, [chainTree(10000)], T1)
    expect(Object.keys(next.nodes)).toHaveLength(10001)
    expect(depthOf(extractTree(next, ids[0])!)).toBe(10000)
  })


  it('10000 層的分支也能從剪貼簿解析（#140）', () => {
    const node = '{"content":[{"type":"text","text":"x"}],"style":{},"collapsed":false,"children":['
    const json = `{"app":"sprout","version":1,"kind":"nodes","fileId":"f","trees":[${node.repeat(10000)}${']}'.repeat(10000)}]}`
    const payload = decodePayload(json)
    expect(payload?.kind === 'nodes' && depthOf(payload.trees[0])).toBe(10000)
  })
})

describe('循環資料（#140）', () => {
  it('取出分支時每個節點只走一次', () => {
    const canvas = cyclic()
    const tree = extractTree(canvas, canvas.rootId)!
    expect(tree.children).toHaveLength(1)
    expect(tree.children[0].children).toHaveLength(1)
    expect(tree.children[0].children[0].children).toHaveLength(0)
  })
})

describe('備註隨分支複製', () => {
  it('節點與關聯線的備註一起複製、貼上', () => {
    const { file, a, b } = sample()
    let canvas = setNote(file, { kind: 'node', id: b }, [text('節點備註'), image], T0)
    const added = addRelation(canvas, a, b, T0)
    canvas = setNote(added.canvas, { kind: 'relation', id: added.relationId! }, [text('線備註')], T0)
    const tree = extractTree(canvas, a)!
    const relations = extractRelations(canvas, [tree])
    expect(tree.note).toBeUndefined()
    expect(tree.children[0].note).toEqual([text('節點備註'), image])
    expect(relations[0].note).toEqual([text('線備註')])

    const payload = decodePayload(encodePayload({ kind: 'nodes', fileId: 'f', trees: [tree], relations }))!
    expect(payload.kind === 'nodes' && payload.trees[0].children[0].note).toEqual([text('節點備註'), image])
    const { canvas: pasted, ids } = insertTrees(canvas, canvas.rootId, payload.kind === 'nodes' ? payload.trees : [], T1, relations)
    const newB = pasted.nodes[pasted.nodes[ids[0]].children[0]]
    expect(pasted.nodes[ids[0]].note).toBeUndefined()
    expect(newB.note).toEqual([text('節點備註'), image])
    const copied = Object.values(relationsOf(pasted)).find((r) => r.sourceId === ids[0])!
    expect(copied.note).toEqual([text('線備註')])
  })

  it('備註類型隨分支複製；貼上時不在類型清單中的類型改為無類型', () => {
    const { file, a, b } = sample()
    let canvas = setNoteType(setNote(file, { kind: 'node', id: a }, [text('甲')], T0), { kind: 'node', id: a }, 'known', T0)
    canvas = setNoteType(setNote(canvas, { kind: 'node', id: b }, [text('乙')], T0), { kind: 'node', id: b }, 'gone', T0)
    const added = addRelation(canvas, a, b, T0)
    const relation = { kind: 'relation', id: added.relationId! } as const
    canvas = setNoteType(setNote(added.canvas, relation, [text('線')], T0), relation, 'known', T0)
    const tree = extractTree(canvas, a)!
    const relations = extractRelations(canvas, [tree])
    expect(tree.noteType).toBe('known')
    expect(tree.children[0].noteType).toBe('gone')
    expect(relations[0].noteType).toBe('known')

    const payload = decodePayload(encodePayload({ kind: 'nodes', fileId: 'f', trees: [tree], relations }))!
    const trees = payload.kind === 'nodes' ? payload.trees : []
    const { canvas: pasted, ids } = insertTrees(canvas, canvas.rootId, trees, T1, relations, undefined, new Set(['known']))
    const newA = pasted.nodes[ids[0]]
    expect(newA.noteType).toBe('known')
    expect('noteType' in pasted.nodes[newA.children[0]]).toBe(false)
    expect(Object.values(relationsOf(pasted)).find((r) => r.sourceId === ids[0])!.noteType).toBe('known')
    const { canvas: other, ids: otherIds } = insertTrees(canvas, canvas.rootId, trees, T1, relations)
    expect('noteType' in other.nodes[otherIds[0]]).toBe(false)
  })

  it('展開狀態隨分支複製，貼上時只保留合法值', () => {
    const { file, a, b } = sample()
    let canvas = setNote(setNote(file, { kind: 'node', id: a }, [text('甲')], T0), { kind: 'node', id: b }, [text('乙')], T0)
    canvas = { ...canvas, nodes: { ...canvas.nodes, [a]: { ...canvas.nodes[a], noteDisplay: 'shown' }, [b]: { ...canvas.nodes[b], noteDisplay: 'x' as never } } }
    const tree = extractTree(canvas, a)!
    expect(tree.noteDisplay).toBe('shown')
    const { canvas: pasted, ids } = insertTrees(canvas, canvas.rootId, [tree], T1)
    expect(pasted.nodes[ids[0]].noteDisplay).toBe('shown')
    expect('noteDisplay' in pasted.nodes[pasted.nodes[ids[0]].children[0]]).toBe(false)
  })

  it('備註樣式隨分支複製，貼上時只保留合法值', () => {
    const { file, a, b } = sample()
    let canvas = setNote(setNote(file, { kind: 'node', id: a }, [text('甲')], T0), { kind: 'node', id: b }, [text('乙')], T0)
    canvas = {
      ...canvas,
      nodes: {
        ...canvas.nodes,
        [a]: { ...canvas.nodes[a], noteStyle: { borderColor: '#3182ce' } },
        [b]: { ...canvas.nodes[b], noteStyle: { fontSize: 13 } as never },
      },
    }
    const tree = extractTree(canvas, a)!
    expect(tree.noteStyle).toEqual({ borderColor: '#3182ce' })
    const { canvas: pasted, ids } = insertTrees(canvas, canvas.rootId, [tree], T1)
    expect(pasted.nodes[ids[0]].noteStyle).toEqual({ borderColor: '#3182ce' })
    expect('noteStyle' in pasted.nodes[pasted.nodes[ids[0]].children[0]]).toBe(false)
  })

  it('空白備註貼上後視為沒有備註', () => {
    const { file } = sample()
    const { canvas, ids } = insertTrees(file, file.rootId, [{ ...leaf([text('x')]), note: [text('')] }], T1)
    expect('note' in canvas.nodes[ids[0]]).toBe(false)
  })

  it('備註格式不符時不視為本工具內容', () => {
    const bad = { app: 'sprout', version: 1, kind: 'nodes', fileId: 'f', trees: [{ ...leaf([text('x')]), note: 'x' }] }
    expect(decodePayload(JSON.stringify(bad))).toBeNull()
  })
})

describe('分支的標籤', () => {
  const tags = {
    t1: { id: 't1', name: '待辦', color: '#e53e3e', updatedAt: T0 },
    t2: { id: 't2', name: '前端', color: '#3182ce', updatedAt: T0 },
  }

  it('複製時帶入名稱與顏色（依加入順序），清單中已不存在的略過', () => {
    const { file, a, b } = sample()
    const tagged: Canvas = {
      ...file,
      nodes: { ...file.nodes, [a]: { ...file.nodes[a], tags: ['t2', 'gone', 't1'] }, [b]: { ...file.nodes[b], tags: ['t1'] } },
    }
    const tree = extractTree(tagged, a, tags)!
    expect(tree.tags).toEqual([
      { name: '前端', color: '#3182ce' },
      { name: '待辦', color: '#e53e3e' },
    ])
    expect(tree.children[0].tags).toEqual([{ name: '待辦', color: '#e53e3e' }])
    expect(extractTree(file, a, tags)!.tags).toBeUndefined()
    expect(collectTags([tree]).map((tag) => tag.name)).toEqual(['前端', '待辦', '待辦'])
  })

  it('有 typeName 時帶入類型名稱；剪貼簿格式保留，類型不是字串時不接受', () => {
    const { file, a } = sample()
    const tagged: Canvas = { ...file, nodes: { ...file.nodes, [a]: { ...file.nodes[a], tags: ['t1'] } } }
    const tree = extractTree(tagged, a, tags, (tag) => (tag.id === 't1' ? '狀態' : '一般'))!
    expect(tree.tags).toEqual([{ name: '待辦', color: '#e53e3e', type: '狀態' }])
    const payload: ClipPayload = { kind: 'nodes', fileId: 'f', trees: [tree] }
    expect(decodePayload(encodePayload(payload))).toEqual(payload)
    const broken = { ...payload, trees: [{ ...tree, tags: [{ name: '待辦', type: 1 }] }] }
    expect(decodePayload(JSON.stringify({ app: 'sprout', version: 1, ...broken }))).toBeNull()
  })

  it('貼上時依名稱轉為 ID，對應不到的略過', () => {
    const { file } = sample()
    const ids: Record<string, string> = { 待辦: 'x1' }
    const { canvas, ids: added } = insertTrees(
      file,
      file.rootId,
      [{ ...leaf([text('新')]), tags: [{ name: '待辦' }, { name: '沒有' }] }],
      T1,
      [],
      (name) => ids[name],
    )
    expect(canvas.nodes[added[0]].tags).toEqual(['x1'])
  })

  it('剪貼簿格式保留標籤；標籤格式不符時整個不接受', () => {
    const tree = { ...leaf([text('a')]), tags: [{ name: '待辦', color: '#e53e3e' }] }
    const payload: ClipPayload = { kind: 'nodes', fileId: 'f', trees: [tree] }
    expect(decodePayload(encodePayload(payload))).toEqual(payload)
    const broken = { ...payload, trees: [{ ...tree, tags: [{ name: 1 }] }] }
    expect(decodePayload(JSON.stringify({ app: 'sprout', version: 1, ...broken }))).toBeNull()
  })

  it('複製與貼上保留固定寬度；不合法的寬度略過', () => {
    const { file, a } = sample()
    const tree = extractTree(setNodeWidth(file, [a], 180, T1), a)!
    expect(tree.width).toBe(180)
    const pasted = insertTrees(file, file.rootId, [tree, { ...tree, width: -5 }], T1)
    expect(pasted.canvas.nodes[pasted.ids[0]].width).toBe(180)
    expect('width' in pasted.canvas.nodes[pasted.ids[1]]).toBe(false)
  })
})

describe('outlineTrees 程式碼區塊', () => {
  const show = (nodes: ClipNode[]): unknown => nodes.map((node) => [node.content.map((s) => (s.type === 'text' ? s.text : s.type)).join(''), show(node.children)])

  it('程式碼區塊整段成為一個節點，保留區塊內的縮排與空行', () => {
    const trees = outlineTrees([{ type: 'text', text: '說明\n  ```js\n  if (a) {\n\n    b()\n  }\n  ```\n下一行' }])
    expect(show(trees)).toEqual([
      ['說明', [['```js\nif (a) {\n\n  b()\n}\n```', []]]],
      ['下一行', []],
    ])
  })

  it('沒有結尾記號時延續到最後', () => {
    expect(show(outlineTrees([{ type: 'text', text: '```\na\nb' }]))).toEqual([['```\na\nb', []]])
  })
})
