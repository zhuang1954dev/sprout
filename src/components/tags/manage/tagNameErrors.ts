import { hasInnerSpace } from '../../../core/tagChoices'
import type { MindFile } from '../../../core/model'
import { findTagByName } from '../../../core/tags'
import type { TagTypeNameError } from '../../../core/tagTypes'
import { tagTypeNameError } from '../../../core/tagTypes'
import { SPACE_ERROR } from '../useTagPicker'

const TYPE_ERRORS: Record<TagTypeNameError, string> = { blank: '類型名稱不能空白', duplicate: '類型名稱已存在' }

export function typeNameMessage(file: MindFile, name: string, typeId?: string): string | null {
  const error = tagTypeNameError(file, name, typeId)
  return error && TYPE_ERRORS[error]
}

export function newTagMessage(file: MindFile, name: string): string | null {
  if (hasInnerSpace(name)) return SPACE_ERROR
  return findTagByName(file, name) ? '標籤名稱已存在' : null
}
