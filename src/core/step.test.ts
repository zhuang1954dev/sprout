import { describe, expect, it } from 'vitest'
import { textContent } from './content'
import { mergeFile } from './mergeFile'
import type { MindFile } from './model'
import * as ops from './operations'
import { addRelation, relationsOf } from './relations'
import { createStep, redoStep, undoStep } from './step'
import type { Step } from './step'
import { addTagByName, deleteTag, renameTag, tagsOf } from './tags'
import { addTagType, defaultTagTypeId, deleteTagType, setDefaultTagType, setTagType, tagTypesOf } from './tagTypes'

const NOW = 5000

/** 去掉修改時間，只比內容；沒有標籤、關聯線、類型清單和空清單視為相同 */
function contentOf(file: MindFile): unknown {
  return JSON.parse(
    JSON.stringify(
      {
        title: file.title,
        canvases: file.canvases.map((canvas) => ({ ...canvas, relations: relationsOf(canvas) })),
        tags: tagsOf(file),
        tagTypes: tagTypesOf(file),
        defaultTagType: defaultTagTypeId(file),
      },
      (key, value) => (key === 'updatedAt' ? undefined : value),
    ),
  )
}

const first = (file: MindFile) => file.canvases[0]
const at = (file: MindFile) => ({ canvasId: first(file).id, nodeId: null })

function stepOf(before: MindFile, after: MindFile): Step {
  const step = createStep(before, after, at(before))
  if (!step) throw new Error('沒有變動')
  return step
}

/** 改回後內容同修改前，重做後同修改後 */
function expectRoundTrip(before: MindFile, after: MindFile) {
  const step = stepOf(before, after)
  const undone = undoStep(after, step, NOW)
  expect(contentOf(undone)).toEqual(contentOf(before))
  expect(contentOf(redoStep(undone, step, NOW + 1))).toEqual(contentOf(after))
}

/** 根節點底下有 A（含子節點 A1）與 B，A1 連到 B */
function sample() {
  let canvas = first(ops.createFile('根', 1))
  const file = { ...ops.createFile('檔案', 1), canvases: [canvas] }
  const add = (parentId: string, text: string) => {
    const added = ops.addChild(canvas, parentId, 1)
    canvas = ops.updateContent(added.canvas, added.nodeId!, textContent(text), 1)
    return added.nodeId!
  }
  const a = add(canvas.rootId, 'A')
  const a1 = add(a, 'A1')
  const b = add(canvas.rootId, 'B')
  const linked = addRelation(canvas, a1, b, 1)
  return { file: ops.replaceCanvas(file, linked.canvas), a, a1, b, relationId: linked.relationId! }
}

const edit = (file: MindFile, id: string, text: string, now = 100) =>
  ops.replaceCanvas(file, ops.updateContent(first(file), id, textContent(text), now))

describe('createStep', () => {
  it('只記錄有變動的項目與位置', () => {
    const { file, a } = sample()
    const step = createStep(file, edit(file, a, '改'), { canvasId: first(file).id, nodeId: a })!
    expect(step.at).toEqual({ canvasId: first(file).id, nodeId: a })
    const change = step.canvases[first(file).id]
    expect(change.kind === 'items' && Object.keys(change.nodes)).toEqual([a])
    expect(change.kind === 'items' && [change.fields, change.relations]).toEqual([undefined, {}])
    expect([step.tags, step.tagTypes, step.defaultTagType]).toEqual([{}, {}, undefined])
  })

  it('沒有變動，或只改檔名、所屬資料夾、釘選時回傳 null', () => {
    const { file } = sample()
    expect(createStep(file, file, at(file))).toBeNull()
    expect(createStep(file, { ...ops.renameFile(file, '新檔名'), folderId: 'f', pinned: true, organizedAt: 9 }, at(file))).toBeNull()
  })
})

describe('undoStep、redoStep', () => {
  it('只影響該步驟的項目，其他項目維持目前內容', () => {
    const { file, a, b } = sample()
    const edited = edit(file, a, '改A')
    const step = stepOf(file, edited)
    const later = { ...edit(edited, b, '改B', 200), title: '新檔名', folderId: 'f' }
    const undone = undoStep(later, step, NOW)
    expect(first(undone).nodes[a].content).toEqual(textContent('A'))
    expect(first(undone).nodes[b]).toBe(first(later).nodes[b])
    expect([undone.title, undone.folderId]).toEqual(['新檔名', 'f'])
    const redone = redoStep(undone, step, NOW + 1)
    expect(first(redone).nodes[a].content).toEqual(textContent('改A'))
    expect(first(redone).nodes[b]).toBe(first(later).nodes[b])
  })

  it('改回與重做的項目、所在畫布與檔案的修改時間為目前時間', () => {
    const { file, a, b } = sample()
    const edited = edit(file, a, '改')
    const step = stepOf(file, edited)
    const undone = undoStep(edited, step, NOW)
    expect([undone.updatedAt, first(undone).updatedAt, first(undone).nodes[a].updatedAt]).toEqual([NOW, NOW, NOW])
    expect(first(undone).nodes[b].updatedAt).toBe(1)
    expect(first(redoStep(undone, step, NOW + 1)).nodes[a].updatedAt).toBe(NOW + 1)
  })

  it('不修改原本的檔案與步驟', () => {
    const { file, a } = sample()
    const deleted = ops.replaceCanvas(file, ops.deleteNode(first(file), a, 100))
    const step = stepOf(file, deleted)
    const copies = structuredClone([deleted, step])
    redoStep(undoStep(deleted, step, NOW), step, NOW)
    expect([deleted, step]).toEqual(copies)
  })

  it('新增節點', () => {
    const { file, a } = sample()
    expectRoundTrip(file, ops.replaceCanvas(file, ops.addChild(first(file), a, 100).canvas))
  })

  it('刪除節點：分支與連到它的關聯線一起恢復', () => {
    const { file, a, a1, relationId } = sample()
    const deleted = ops.replaceCanvas(file, ops.deleteNode(first(file), a, 100))
    expectRoundTrip(file, deleted)
    const undone = undoStep(deleted, stepOf(file, deleted), NOW)
    expect(first(undone).nodes[a1]).toBeDefined()
    expect(relationsOf(first(undone))[relationId]).toBeDefined()
  })

  it('搬移節點、切換版面、新增關聯線', () => {
    const { file, a, a1, b } = sample()
    expectRoundTrip(file, ops.replaceCanvas(file, ops.moveNode(first(file), a1, b, 0, 100)))
    expectRoundTrip(file, ops.replaceCanvas(file, ops.setLayout(first(file), 'logic', 100)))
    expectRoundTrip(file, ops.replaceCanvas(file, addRelation(first(file), a, b, 100).canvas))
  })

  it('新增、改名、刪除畫布；刪除後恢復在原本的位置', () => {
    const { file } = sample()
    const two = ops.addCanvas(file, '二', 100).file
    const three = ops.addCanvas(two, '三', 100).file
    expectRoundTrip(file, two)
    expectRoundTrip(three, ops.renameCanvas(three, three.canvases[1].id, '新名稱', 100))
    for (const canvas of three.canvases) expectRoundTrip(three, ops.deleteCanvas(three, canvas.id, 100))
  })

  it('新增、改名、刪除標籤；刪除時所有畫布貼著它的節點一起恢復', () => {
    const { file, a } = sample()
    const second = ops.addCanvas(file, '二', 2)
    const root = second.file.canvases[1].rootId
    const tagged = addTagByName(second.file, first(file).id, a, '待辦', '#ff0000', 3)
    const [tagId] = Object.keys(tagsOf(tagged))
    const both = addTagByName(tagged, second.canvasId, root, '待辦', '#ff0000', 4)
    expectRoundTrip(second.file, tagged)
    expectRoundTrip(both, renameTag(both, tagId, '完成', 100))
    const deleted = deleteTag(both, tagId, 100)
    expectRoundTrip(both, deleted)
    expect(Object.keys(stepOf(both, deleted).canvases)).toHaveLength(2)
  })

  it('標籤類型：新增、指定預設、改變標籤的類型、刪除', () => {
    const { file, a } = sample()
    const tagged = addTagByName(file, first(file).id, a, '待辦', '#ff0000', 2)
    const [tagId] = Object.keys(tagsOf(tagged))
    const added = addTagType(tagged, '狀態', 3)!
    expectRoundTrip(tagged, added.file)
    expectRoundTrip(added.file, setDefaultTagType(added.file, added.id, 100))
    const typed = setTagType(added.file, tagId, added.id, 4)
    expectRoundTrip(added.file, typed)
    expectRoundTrip(typed, deleteTagType(typed, added.id, 100))
  })

  it('改回預設類型的指定後，和已同步的版本合併仍維持改回的結果', () => {
    const { file } = sample()
    const added = addTagType(file, '狀態', 3)!
    const synced = setDefaultTagType(added.file, added.id, 100)
    const undone = undoStep(synced, stepOf(added.file, synced), NOW)
    expect(defaultTagTypeId(mergeFile(synced, undone, synced))).toBe(defaultTagTypeId(added.file))
  })

  it('連續多步依序改回與重做', () => {
    const { file, a, a1, b } = sample()
    const changes: ((f: MindFile) => MindFile)[] = [
      (f) => edit(f, a, '一'),
      (f) => edit(f, a, '二'),
      (f) => ops.replaceCanvas(f, ops.moveNode(first(f), b, a, 0, 101)),
      (f) => ops.addCanvas(f, '新', 102).file,
      (f) => addTagByName(f, first(f).id, a1, '待辦', '#ff0000', 103),
      (f) => ops.replaceCanvas(f, ops.deleteNode(first(f), a, 104)),
      (f) => ops.deleteCanvas(f, first(f).id, 105),
    ]
    const files = [file]
    for (const change of changes) files.push(change(files[files.length - 1]))
    const steps = files.slice(1).map((after, i) => stepOf(files[i], after))
    let current = files[files.length - 1]
    for (let i = steps.length - 1; i >= 0; i--) {
      current = undoStep(current, steps[i], NOW + i)
      expect(contentOf(current)).toEqual(contentOf(files[i]))
    }
    steps.forEach((step, i) => {
      current = redoStep(current, step, NOW + 100 + i)
      expect(contentOf(current)).toEqual(contentOf(files[i + 1]))
    })
  })
})
