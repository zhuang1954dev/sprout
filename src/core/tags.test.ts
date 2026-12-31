import { describe, expect, it } from 'vitest'
import type { MindFile } from './model'
import { addCanvas, addChild, createFile, replaceCanvas } from './operations'
import {
  createTag,
  addTagByName,
  clipTagIds,
  DEFAULT_TAG_COLOR,
  deleteTag,
  exceedsTagLimit,
  findTagByName,
  MAX_FILE_TAGS,
  MAX_NODE_TAGS,
  nextTagColor,
  normalizeTagName,
  recolorTag,
  renameTag,
  resolveTags,
  sanitizeTags,
  setNodeTag,
  sortedTags,
  tagsOf,
} from './tags'
import { addTagType, GENERAL_TAG_TYPE_ID, typeOfTag } from './tagTypes'

const RED = '#e53e3e'
const BLUE = '#3182ce'

/** 兩個畫布：第一個有根節點與一個子節點，第二個只有根節點 */
function setup() {
  const file = createFile('主題', 0)
  const first = file.canvases[0]
  const child = addChild(first, first.rootId, 0)
  const withChild = replaceCanvas(file, child.canvas)
  const added = addCanvas(withChild, '第二', 0)
  const second = added.file.canvases[1]
  return { file: added.file, canvasId: first.id, rootId: first.rootId, childId: child.nodeId!, secondId: second.id, secondRoot: second.rootId }
}

const nodeTags = (file: MindFile, canvasId: string, nodeId: string) =>
  file.canvases.find((c) => c.id === canvasId)!.nodes[nodeId].tags

describe('normalizeTagName', () => {
  it('去掉前後空白', () => {
    expect(normalizeTagName('  待辦 ')).toBe('待辦')
  })

  it('空白、含空白或超過 20 個字時不接受', () => {
    expect(normalizeTagName('  ')).toBeNull()
    expect(normalizeTagName('待 辦')).toBeNull()
    expect(normalizeTagName('一'.repeat(20))).toBe('一'.repeat(20))
    expect(normalizeTagName('一'.repeat(21))).toBeNull()
  })
})

describe('addTagByName', () => {
  it('新增標籤並貼到節點，更新節點與檔案的修改時間', () => {
    const { file, canvasId, rootId } = setup()
    const next = addTagByName(file, canvasId, rootId, '待辦', RED, 100)
    const tag = findTagByName(next, '待辦')!
    expect(tag).toMatchObject({ name: '待辦', color: RED, updatedAt: 100 })
    expect(nodeTags(next, canvasId, rootId)).toEqual([tag.id])
    expect(next.canvases[0].nodes[rootId].updatedAt).toBe(100)
    expect(next.updatedAt).toBe(100)
  })

  it('同名標籤（不分大小寫）已存在時沿用，不新增', () => {
    const { file, canvasId, rootId, childId } = setup()
    const a = addTagByName(file, canvasId, rootId, 'Todo', RED, 100)
    const b = addTagByName(a, canvasId, childId, 'todo', BLUE, 200)
    expect(Object.keys(tagsOf(b))).toHaveLength(1)
    expect(nodeTags(b, canvasId, childId)).toEqual(nodeTags(b, canvasId, rootId))
    expect(findTagByName(b, 'TODO')!.color).toBe(RED)
  })

  it('名稱不正確、已貼過或已滿 10 個時回傳原檔案', () => {
    const { file, canvasId, rootId } = setup()
    expect(addTagByName(file, canvasId, rootId, '待 辦', RED)).toBe(file)
    const once = addTagByName(file, canvasId, rootId, '待辦', RED)
    expect(addTagByName(once, canvasId, rootId, '待辦', RED)).toBe(once)
    let full = file
    for (let i = 0; i < MAX_NODE_TAGS; i++) full = addTagByName(full, canvasId, rootId, `t${i}`, RED)
    expect(addTagByName(full, canvasId, rootId, '再一個', RED)).toBe(full)
  })

  it('檔案已有 300 個標籤時不新增，已存在的標籤仍可以加入', () => {
    const { file, canvasId, rootId, childId } = setup()
    const tags = Object.fromEntries(
      Array.from({ length: MAX_FILE_TAGS }, (_, i) => [`id${i}`, { id: `id${i}`, name: `t${i}`, color: RED, updatedAt: 0 }]),
    )
    const full: MindFile = { ...file, tags }
    expect(exceedsTagLimit(full, '新的')).toBe(true)
    expect(exceedsTagLimit(full, 'T1')).toBe(false)
    expect(addTagByName(full, canvasId, rootId, '新的', RED)).toBe(full)
    const next = addTagByName(full, canvasId, childId, 'T1', RED)
    expect(nodeTags(next, canvasId, childId)).toEqual(['id1'])
    expect(Object.keys(tagsOf(next))).toHaveLength(MAX_FILE_TAGS)
    const rest = { ...tags }
    delete rest.id0
    expect(exceedsTagLimit({ ...file, tags: rest }, '新的')).toBe(false)
  })
})

describe('setNodeTag', () => {
  it('撕下標籤；最後一個撕下時省略 tags', () => {
    const { file, canvasId, rootId } = setup()
    const tagged = addTagByName(file, canvasId, rootId, '待辦', RED)
    const id = findTagByName(tagged, '待辦')!.id
    const next = setNodeTag(tagged, canvasId, rootId, id, false, 300)
    expect(next.canvases[0].nodes[rootId].tags).toBeUndefined()
    expect(tagsOf(next)[id]).toBeDefined()
  })

  it('標籤不存在或已是該狀態時回傳原檔案', () => {
    const { file, canvasId, rootId } = setup()
    expect(setNodeTag(file, canvasId, rootId, 'x', true)).toBe(file)
    const tagged = addTagByName(file, canvasId, rootId, '待辦', RED)
    const id = findTagByName(tagged, '待辦')!.id
    expect(setNodeTag(tagged, canvasId, rootId, id, true)).toBe(tagged)
  })
})

describe('createTag', () => {
  it('新增屬於指定類型的標籤，不貼在節點上', () => {
    const { file: base } = setup()
    const { file, id } = addTagType(base, '狀態')!
    const next = createTag(file, '進行中', id, RED)
    const tag = findTagByName(next, '進行中')!
    expect(tag).toMatchObject({ name: '進行中', color: RED })
    expect(typeOfTag(next, tag).id).toBe(id)
    expect(next.canvases).toBe(file.canvases)
  })

  it('名稱有空白、已有同名標籤或類型不存在時不變', () => {
    const { file } = setup()
    const added = createTag(file, '新標籤', GENERAL_TAG_TYPE_ID, RED)
    expect(added).not.toBe(file)
    expect(createTag(added, '新 標籤', GENERAL_TAG_TYPE_ID, RED)).toBe(added)
    expect(createTag(added, '新標籤', GENERAL_TAG_TYPE_ID, BLUE)).toBe(added)
    expect(createTag(added, '其他', 'missing', RED)).toBe(added)
  })
})

describe('renameTag', () => {
  it('改名後所有節點顯示新名稱', () => {
    const { file, canvasId, rootId } = setup()
    const tagged = addTagByName(file, canvasId, rootId, '待辦', RED)
    const id = findTagByName(tagged, '待辦')!.id
    const next = renameTag(tagged, id, 'TODO', 500)
    expect(tagsOf(next)[id]).toMatchObject({ name: 'TODO', updatedAt: 500 })
  })

  it('只改大小寫時照樣改名', () => {
    const { file, canvasId, rootId } = setup()
    const tagged = addTagByName(file, canvasId, rootId, 'todo', RED)
    const id = findTagByName(tagged, 'todo')!.id
    expect(tagsOf(renameTag(tagged, id, 'Todo'))[id].name).toBe('Todo')
  })

  it('新名稱已存在時合併：跨畫布的節點改貼該標籤，同一節點不重複', () => {
    const { file, canvasId, rootId, childId, secondId, secondRoot } = setup()
    let f = addTagByName(file, canvasId, rootId, '待辦', RED)
    f = addTagByName(f, canvasId, rootId, 'TODO', BLUE)
    f = addTagByName(f, canvasId, childId, '待辦', RED)
    f = addTagByName(f, secondId, secondRoot, '待辦', RED)
    const from = findTagByName(f, '待辦')!.id
    const to = findTagByName(f, 'TODO')!.id
    const next = renameTag(f, from, 'todo', 600)
    expect(Object.keys(tagsOf(next))).toEqual([to])
    expect(tagsOf(next)[to].color).toBe(BLUE)
    expect(nodeTags(next, canvasId, rootId)).toEqual([to])
    expect(nodeTags(next, canvasId, childId)).toEqual([to])
    expect(nodeTags(next, secondId, secondRoot)).toEqual([to])
  })

  it('名稱不正確或相同時回傳原檔案', () => {
    const { file, canvasId, rootId } = setup()
    const tagged = addTagByName(file, canvasId, rootId, '待辦', RED)
    const id = findTagByName(tagged, '待辦')!.id
    expect(renameTag(tagged, id, '待 辦')).toBe(tagged)
    expect(renameTag(tagged, id, '待辦')).toBe(tagged)
  })
})

describe('recolorTag', () => {
  it('改顏色；顏色不正確或相同時回傳原檔案', () => {
    const { file, canvasId, rootId } = setup()
    const tagged = addTagByName(file, canvasId, rootId, '待辦', RED)
    const id = findTagByName(tagged, '待辦')!.id
    expect(tagsOf(recolorTag(tagged, id, BLUE, 700))[id]).toMatchObject({ color: BLUE, updatedAt: 700 })
    expect(recolorTag(tagged, id, 'nope')).toBe(tagged)
    expect(recolorTag(tagged, id, RED)).toBe(tagged)
  })
})

describe('deleteTag', () => {
  it('從清單移除，所有畫布的節點一併撕下；沒有標籤時省略清單', () => {
    const { file, canvasId, rootId, secondId, secondRoot } = setup()
    let f = addTagByName(file, canvasId, rootId, '待辦', RED)
    f = addTagByName(f, secondId, secondRoot, '待辦', RED)
    const id = findTagByName(f, '待辦')!.id
    const next = deleteTag(f, id, 800)
    expect(next.tags).toBeUndefined()
    expect(nodeTags(next, canvasId, rootId)).toBeUndefined()
    expect(nodeTags(next, secondId, secondRoot)).toBeUndefined()
    expect(next.canvases[1].updatedAt).toBe(800)
  })

  it('沒有使用的畫布維持原樣', () => {
    const { file, canvasId, rootId } = setup()
    const f = addTagByName(file, canvasId, rootId, '待辦', RED)
    const next = deleteTag(f, findTagByName(f, '待辦')!.id)
    expect(next.canvases[1]).toBe(f.canvases[1])
  })
})

describe('nextTagColor 與 sortedTags', () => {
  it('依序使用顏色，用完從頭開始', () => {
    const { file, canvasId, rootId } = setup()
    const colors = [RED, BLUE]
    expect(nextTagColor(file, colors)).toBe(RED)
    let f = addTagByName(file, canvasId, rootId, 'b', nextTagColor(file, colors))
    expect(nextTagColor(f, colors)).toBe(BLUE)
    f = addTagByName(f, canvasId, rootId, 'a', nextTagColor(f, colors))
    expect(nextTagColor(f, colors)).toBe(RED)
    expect(sortedTags(f).map((t) => t.name)).toEqual(['a', 'b'])
  })
})

describe('依名稱對應標籤（複製貼上、Markdown）', () => {
  it('同名沿用目前檔案的標籤與顏色，沒有就新增；新增時用帶來的顏色', () => {
    const { file, canvasId, rootId } = setup()
    const existing = addTagByName(file, canvasId, rootId, '待辦', RED, 0)
    const { file: next, idOf } = resolveTags(existing, [{ name: 'TODO', color: BLUE }, { name: '待辦', color: BLUE }], [RED], 1)
    expect(idOf('待辦')).toBe(findTagByName(existing, '待辦')!.id)
    expect(tagsOf(next)[idOf('待辦')!].color).toBe(RED)
    expect(tagsOf(next)[idOf('todo')!]).toMatchObject({ name: 'TODO', color: BLUE })
  })

  it('新增的標籤依類型名稱對應目的檔案的類型（不分大小寫），沒有同名類型時用預設類型', () => {
    const { file } = setup()
    const { file: typed, id } = addTagType(file, 'Status', 1)!
    const { file: next, idOf } = resolveTags(typed, [{ name: '甲', type: 'status' }, { name: '乙', type: '沒有' }, { name: '丙' }], [RED], 2)
    expect(tagsOf(next)[idOf('甲')!].typeId).toBe(id)
    expect(tagsOf(next)[idOf('乙')!].typeId).toBeUndefined()
    expect(typeOfTag(next, tagsOf(next)[idOf('乙')!]).id).toBe(GENERAL_TAG_TYPE_ID)
    expect(tagsOf(next)[idOf('丙')!].typeId).toBeUndefined()
  })

  it('沒有顏色或顏色不正確時依序使用 colors；名稱不正確的略過', () => {
    const { file } = setup()
    const { file: next, idOf } = resolveTags(file, [{ name: '甲' }, { name: '乙', color: 'abc' }, { name: '有 空白' }], [RED, BLUE], 1)
    expect(tagsOf(next)[idOf('甲')!].color).toBe(RED)
    expect(tagsOf(next)[idOf('乙')!].color).toBe(BLUE)
    expect(idOf('有 空白')).toBeUndefined()
    expect(Object.keys(tagsOf(next))).toHaveLength(2)
  })

  it('全部已存在時回傳原檔案', () => {
    const { file, canvasId, rootId } = setup()
    const existing = addTagByName(file, canvasId, rootId, '待辦', RED, 0)
    expect(resolveTags(existing, [{ name: '待辦' }], [BLUE], 1).file).toBe(existing)
  })

  it('轉為 ID 時不重複、最多 10 個', () => {
    const names = Array.from({ length: 12 }, (_, i) => ({ name: `t${i}` }))
    const ids = clipTagIds([{ name: 't0' }, ...names], (name) => name)
    expect(ids).toHaveLength(MAX_NODE_TAGS)
    expect(ids[0]).toBe('t0')
  })
})

describe('標籤顏色檢查', () => {
  it('不正確的顏色改回預設，其他保留；都正確時回傳原檔案', () => {
    const { file, canvasId, rootId } = setup()
    const tagged = addTagByName(addTagByName(file, canvasId, rootId, '甲', RED, 0), canvasId, rootId, '乙', BLUE, 0)
    expect(sanitizeTags(tagged)).toBe(tagged)
    const id = findTagByName(tagged, '甲')!.id
    const broken = { ...tagged, tags: { ...tagsOf(tagged), [id]: { ...tagsOf(tagged)[id], color: 'abc' } } }
    const fixed = sanitizeTags(broken)
    expect(tagsOf(fixed)[id].color).toBe(DEFAULT_TAG_COLOR)
    expect(findTagByName(fixed, '乙')!.color).toBe(BLUE)
  })
})
