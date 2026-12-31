import type { Tag, TagType } from './model'
import type { TagSource } from './tagTypes'
import { sortedTagTypes, typeOfTag } from './tagTypes'
import { sortedTags } from './tags'

/** 標籤名稱中間有空白，不能使用 */
export function hasInnerSpace(name: string): boolean {
  return /\s/.test(name.trim())
}

/** 各類型的標籤，類型與標籤都依名稱排序 */
export function tagsByType(file: TagSource): { type: TagType; tags: Tag[] }[] {
  const tags = sortedTags(file)
  return sortedTagTypes(file).map((type) => ({ type, tags: tags.filter((tag) => typeOfTag(file, tag).id === type.id) }))
}

/** 輸入名稱時可以選的標籤 */
export interface TagChoices {
  /** 可以新增的名稱；沒有輸入，或已有相同名稱的標籤時為 null */
  create: string | null
  /** 名稱包含輸入內容的標籤；沒有輸入或名稱不正確時為 null，改列出全部標籤 */
  matches: Tag[] | null
}

/** 依輸入的內容篩選標籤，不分大小寫 */
export function tagChoices(file: TagSource, input: string): TagChoices {
  const name = input.trim()
  if (!name) return { create: null, matches: null }
  if (hasInnerSpace(name)) return { create: name, matches: null }
  const key = name.toLocaleLowerCase()
  const matches = sortedTags(file).filter((tag) => tag.name.toLocaleLowerCase().includes(key))
  return { create: matches.some((tag) => tag.name.toLocaleLowerCase() === key) ? null : name, matches }
}
