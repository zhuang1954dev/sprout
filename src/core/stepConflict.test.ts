import { describe, expect, it } from 'vitest'
import { textContent } from './content'
import type { MindFile } from './model'
import * as ops from './operations'
import { addRelation, deleteRelation } from './relations'
import { createStep } from './step'
import type { Step } from './step'
import { stepsWithoutConflict } from './stepConflict'
import { addTagByName, deleteTag, recolorTag, setNodeTag, tagsOf } from './tags'

const first = (file: MindFile) => file.canvases[0]
const onCanvas = (change: (canvas: MindFile['canvases'][0]) => MindFile['canvases'][0]) => (file: MindFile) =>
  ops.replaceCanvas(file, change(first(file)))
const edit = (id: string, text: string) => onCanvas((canvas) => ops.updateContent(canvas, id, textContent(text), 100))
const move = (id: string, parentId: string) => onCanvas((canvas) => ops.moveNode(canvas, id, parentId, 0, 100))
const remove = (id: string) => onCanvas((canvas) => ops.deleteNode(canvas, id, 100))

/** 根節點底下有 a、b、c */
function sample() {
  const file = ops.createFile('根', 1)
  let canvas = first(file)
  const ids = ['a', 'b', 'c'].map(() => {
    const added = ops.addChild(canvas, canvas.rootId, 1)
    canvas = added.canvas
    return added.nodeId!
  })
  return { file: ops.replaceCanvas(file, canvas), a: ids[0], b: ids[1], c: ids[2] }
}

type Edit = (file: MindFile) => MindFile

/** 依序做 edits 後，其他裝置再做 remote；回傳仍可復原的步驟是第幾個（0 起算） */
function kept(file: MindFile, edits: Edit[], remote: Edit): number[] {
  const steps: Step[] = []
  let current = file
  for (const change of edits) {
    const next = change(current)
    steps.push(createStep(current, next, { canvasId: first(file).id, nodeId: null })!)
    current = next
  }
  const left = stepsWithoutConflict(steps.toReversed(), current, structuredClone(remote(current)))
  return left.map((step) => steps.indexOf(step)).reverse()
}

describe('stepsWithoutConflict', () => {
  it('只移除改到同一個節點的步驟', () => {
    const { file, a, b, c } = sample()
    expect(kept(file, [edit(a, '1'), edit(b, '2'), edit(c, '3')], edit(b, '別台'))).toEqual([0, 2])
  })

  it('內容相同、只有修改時間不同時不移除', () => {
    const { file, a } = sample()
    const touch = onCanvas((canvas) => ({ ...canvas, nodes: { ...canvas.nodes, [a]: { ...canvas.nodes[a], updatedAt: 999 } } }))
    expect(kept(file, [edit(a, '1')], touch)).toEqual([0])
  })

  it('移除「刪除節點」後，之前修改該節點的步驟也移除', () => {
    const { file, a, b } = sample()
    const root = first(file).rootId
    expect(kept(file, [edit(a, '1'), edit(b, '2'), remove(a)], edit(root, '別台'))).toEqual([1])
  })

  it('其他裝置連線到新增的節點：移除「新增」，節點只改文字時保留「連線」', () => {
    const { file, a, b } = sample()
    let added = ''
    const add = onCanvas((canvas) => {
      const result = ops.addChild(canvas, canvas.rootId, 100)
      added = result.nodeId!
      return result.canvas
    })
    expect(kept(file, [add, edit(a, '1')], (f) => onCanvas((canvas) => addRelation(canvas, added, b, 200).canvas)(f))).toEqual([1])
    const link = onCanvas((canvas) => addRelation(canvas, a, b, 100).canvas)
    expect(kept(file, [link], edit(a, '別台'))).toEqual([0])
  })

  it('其他裝置刪除關聯線的一端：和這條線有關的步驟移除', () => {
    const { file, a, b, c } = sample()
    const linked = addRelation(first(file), a, b, 50)
    const start = ops.replaceCanvas(file, linked.canvas)
    const unlink = onCanvas((canvas) => deleteRelation(canvas, linked.relationId!, 100))
    expect(kept(start, [unlink, edit(c, '1')], remove(b))).toEqual([1])
  })

  it('兩邊各自搬移節點時移除搬移的步驟', () => {
    const { file, a, b, c } = sample()
    expect(kept(file, [edit(c, '1'), move(a, b)], move(b, c))).toEqual([])
    expect(kept(file, [move(a, b)], edit(c, '別台'))).toEqual([0])
  })

  it('標籤：其他裝置貼上新增的標籤時移除「新增標籤」；各自改不同標籤時保留', () => {
    const { file, a, b } = sample()
    const canvasId = first(file).id
    const add: Edit = (f) => addTagByName(f, canvasId, a, '待辦', '#ff0000', 100)
    const stick: Edit = (f) => setNodeTag(f, canvasId, b, Object.keys(tagsOf(f))[0], true, 200)
    expect(kept(file, [add], stick)).toEqual([])
    const two = addTagByName(add(file), canvasId, a, '完成', '#00ff00', 100)
    const [x, y] = Object.keys(tagsOf(two))
    expect(kept(two, [(f) => recolorTag(f, x, '#111111', 100)], (f) => deleteTag(f, y, 200))).toEqual([0])
  })

  it('畫布：其他裝置改了新增的畫布時移除「新增畫布」；改其他畫布時保留', () => {
    const { file, a } = sample()
    const add: Edit = (f) => ops.addCanvas(f, '二', 100).file
    const editSecond: Edit = (f) =>
      ops.replaceCanvas(f, ops.updateContent(f.canvases[1], f.canvases[1].rootId, textContent('別台'), 200))
    expect(kept(file, [add], editSecond)).toEqual([])
    expect(kept(file, [add], edit(a, '別台'))).toEqual([0])
    expect(kept(add(file), [edit(a, '1')], (f) => ops.deleteCanvas(f, f.canvases[0].id, 200))).toEqual([])
  })
})
