import { describe, expect, it } from 'vitest'
import type { MindFile, Tag } from './model'
import { createFile } from './operations'
import {
  tagTypeNameError,
  addTagType,
  clearMissingTagTypes,
  defaultTagTypeId,
  deleteTagType,
  GENERAL_TAG_STYLE,
  GENERAL_TAG_TYPE_ID,
  mergeTagTypes,
  normalizeTagTypeName,
  renameTagType,
  sanitizeTagTypes,
  setDefaultTagType,
  setTagType,
  setTagTypeStyle,
  tagTypesOf,
  typeOfTag,
} from './tagTypes'

const tag = (id: string, typeId?: string): Tag => ({ id, name: id, color: '#e53e3e', updatedAt: 1, ...(typeId && { typeId }) })

/** 有標籤 a、b 的新檔案 */
function setup(): MindFile {
  return { ...createFile('主題', 0), tags: { a: tag('a'), b: tag('b') } }
}

function withType(file: MindFile, name: string, now = 10): { file: MindFile; id: string } {
  return addTagType(file, name, now)!
}

describe('tagTypeNameError', () => {
  it('空白或和其他類型同名時不能使用，改名時可以和自己同名', () => {
    const { file, id } = withType(setup(), '狀態')
    expect(tagTypeNameError(file, ' ')).toBe('blank')
    expect(tagTypeNameError(file, '狀態')).toBe('duplicate')
    expect(tagTypeNameError(file, '狀態', id)).toBeNull()
    expect(tagTypeNameError(file, '人員')).toBeNull()
  })
})

describe('預設類型「一般」', () => {
  it('新檔案只有「一般」：節點內下方、靠左、圓角、無框線、填色', () => {
    const file = setup()
    expect(Object.keys(tagTypesOf(file))).toEqual([GENERAL_TAG_TYPE_ID])
    expect(tagTypesOf(file)[GENERAL_TAG_TYPE_ID]).toMatchObject({ name: '一般', style: GENERAL_TAG_STYLE })
    expect(GENERAL_TAG_STYLE).toMatchObject({ placement: 'inside-bottom', align: 'start', shape: 'rounded', borderWidth: 0, fill: true })
    expect(defaultTagTypeId(file)).toBe(GENERAL_TAG_TYPE_ID)
    expect(typeOfTag(file, file.tags!.a).id).toBe(GENERAL_TAG_TYPE_ID)
  })
})

describe('類型操作', () => {
  it('新增：名稱不能空白、最多 20 字、不分大小寫不重複', () => {
    const file = setup()
    expect(addTagType(file, '  ')).toBeNull()
    expect(addTagType(file, 'x'.repeat(21))).toBeNull()
    expect(normalizeTagTypeName(' 重 要 ')).toBe('重 要')
    const { file: next, id } = withType(file, 'Done')
    expect(tagTypesOf(next)[id]).toMatchObject({ name: 'Done', style: GENERAL_TAG_STYLE, updatedAt: 10 })
    expect(tagTypesOf(next)[GENERAL_TAG_TYPE_ID]).toBeDefined()
    expect(addTagType(next, 'done')).toBeNull()
    expect(addTagType(next, '一般')).toBeNull()
  })

  it('改名：和其他類型重複或空白時不變', () => {
    const { file, id } = withType(setup(), '甲')
    expect(renameTagType(file, id, '一般')).toBe(file)
    expect(renameTagType(file, id, ' ')).toBe(file)
    expect(tagTypesOf(renameTagType(file, id, '乙', 20))[id]).toMatchObject({ name: '乙', updatedAt: 20 })
  })

  it('改樣式：只改指定欄位，不合法的值改回「一般」，沒有改變時回傳原檔案', () => {
    const { file, id } = withType(setup(), '甲')
    const next = setTagTypeStyle(file, id, { placement: 'outside-right', fontSize: 16 }, 20)
    expect(tagTypesOf(next)[id].style).toEqual({ ...GENERAL_TAG_STYLE, placement: 'outside-right', fontSize: 16 })
    expect(setTagTypeStyle(next, id, { placement: 'outside-right' })).toBe(next)
    expect(tagTypesOf(setTagTypeStyle(next, id, { fontSize: 13 }, 30))[id].style.fontSize).toBe(GENERAL_TAG_STYLE.fontSize)
  })

  it('指定預設：沒有指定類型的標籤跟著改用新的預設類型', () => {
    const { file, id } = withType(setup(), '甲')
    const next = setDefaultTagType(file, id, 20)
    expect(next.defaultTagType).toEqual({ id, updatedAt: 20 })
    expect(typeOfTag(next, next.tags!.a).id).toBe(id)
    expect(setDefaultTagType(next, id)).toBe(next)
  })

  it('刪除：屬於它的標籤改成預設類型；預設類型不能刪除', () => {
    const { file: withA, id } = withType(setup(), '甲')
    const file = setTagType(withA, 'a', id, 20)
    expect(typeOfTag(file, file.tags!.a).id).toBe(id)
    const next = deleteTagType(file, id, 30)
    expect(tagTypesOf(next)[id]).toBeUndefined()
    expect(next.tags!.a).toEqual({ ...tag('a'), updatedAt: 30 })
    expect(next.tags!.b).toBe(file.tags!.b)
    expect(deleteTagType(next, GENERAL_TAG_TYPE_ID)).toBe(next)
  })

  it('改變標籤的類型：類型不存在或沒有改變時回傳原檔案', () => {
    const { file, id } = withType(setup(), '甲')
    expect(setTagType(file, 'a', 'missing')).toBe(file)
    expect(setTagType(file, 'a', GENERAL_TAG_TYPE_ID)).toBe(file)
    expect(setTagType(file, 'a', id, 20).tags!.a).toMatchObject({ typeId: id, updatedAt: 20 })
  })
})

describe('類型合併', () => {
  const base = () => withType(setup(), '甲', 100)

  it('兩邊各新增不同的類型都保留；只有一邊改過取那邊，都改過取較晚者', () => {
    const { file, id } = base()
    const local = withType(file, '乙', 200).file
    const remote = renameTagType(withType(file, '丙', 200).file, id, '甲2', 300)
    const merged = mergeTagTypes(file, local, remote)
    expect(Object.values(merged.tagTypes!).map((t) => t.name).sort()).toEqual(['一般', '丙', '乙', '甲2'].sort())
    const restyled = setTagTypeStyle(file, id, { fill: false }, 400)
    const both = mergeTagTypes(file, restyled, remote).tagTypes![id]
    expect(both).toMatchObject({ name: '甲', style: { fill: false }, updatedAt: 400 })
  })

  it('一邊刪除、另一邊沒改：刪除；另一邊改過：保留', () => {
    const { file, id } = base()
    const deleted = deleteTagType(file, id, 200)
    expect(mergeTagTypes(file, deleted, file).tagTypes![id]).toBeUndefined()
    const renamed = renameTagType(file, id, '乙', 300)
    expect(mergeTagTypes(file, deleted, renamed).tagTypes![id].name).toBe('乙')
  })

  it('預設類型的指定以較晚為準', () => {
    const { file, id } = base()
    const local = setDefaultTagType(file, id, 300)
    const { file: remoteBase, id: other } = withType(file, '乙', 200)
    const remote = setDefaultTagType(remoteBase, other, 400)
    expect(mergeTagTypes(file, local, remote).defaultTagType).toEqual({ id: other, updatedAt: 400 })
  })

  it('所屬類型已被刪除的標籤改用預設類型', () => {
    const { file, id } = base()
    const assigned = setTagType(file, 'a', id, 200)
    const cleared = clearMissingTagTypes({ ...assigned, tagTypes: { [GENERAL_TAG_TYPE_ID]: tagTypesOf(file)[GENERAL_TAG_TYPE_ID] } })
    expect(cleared.tags!.a.typeId).toBeUndefined()
    expect(clearMissingTagTypes(assigned)).toBe(assigned)
  })
})

describe('sanitizeTagTypes', () => {
  it('不合法的樣式欄位改回「一般」', () => {
    const { file, id } = withType(setup(), '甲')
    const broken = { ...file, tagTypes: { ...file.tagTypes, [id]: { ...file.tagTypes![id], style: { placement: 'nowhere', fill: false } } } } as unknown as MindFile
    expect(sanitizeTagTypes(broken).tagTypes![id].style).toEqual({ ...GENERAL_TAG_STYLE, fill: false })
  })
})
