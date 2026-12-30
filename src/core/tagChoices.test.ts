import { describe, expect, it } from 'vitest'
import type { Tag } from './model'
import { GENERAL_TAG_STYLE, GENERAL_TAG_TYPE } from './tagTypes'
import { hasInnerSpace, tagChoices, tagsByType } from './tagChoices'

const tag = (id: string, name: string, typeId?: string): Tag => ({ id, name, color: '#e53e3e', updatedAt: 0, ...(typeId && { typeId }) })
const file = {
  tags: { a: tag('a', 'Todo', 'status'), b: tag('b', '訪談'), c: tag('c', '訪談紀錄') },
  tagTypes: { general: GENERAL_TAG_TYPE, status: { id: 'status', name: '狀態', style: GENERAL_TAG_STYLE, updatedAt: 0 } },
}

describe('tagsByType', () => {
  it('每個類型列出所屬的標籤，沒有指定類型的歸在預設類型', () => {
    const byType = Object.fromEntries(tagsByType(file).map(({ type, tags }) => [type.name, tags.map((item) => item.name)]))
    expect(byType).toEqual({ 一般: ['訪談', '訪談紀錄'], 狀態: ['Todo'] })
  })
})

describe('tagChoices', () => {
  it('沒有輸入時列出全部', () => {
    expect(tagChoices(file, '  ')).toEqual({ create: null, matches: null })
  })

  it('列出包含輸入內容的標籤，沒有相同名稱時可以新增', () => {
    const { create, matches } = tagChoices(file, '訪')
    expect(create).toBe('訪')
    expect(matches?.map((item) => item.name)).toEqual(['訪談', '訪談紀錄'])
  })

  it('已有相同名稱（不分大小寫）時不能新增', () => {
    expect(tagChoices(file, 'todo')).toEqual({ create: null, matches: [file.tags.a] })
  })

  it('名稱中間有空白時不篩選', () => {
    expect(tagChoices(file, '待 辦')).toEqual({ create: '待 辦', matches: null })
    expect(hasInnerSpace('待 辦')).toBe(true)
    expect(hasInnerSpace(' 待辦 ')).toBe(false)
  })
})
