import type { IndentDirection } from '../core/lineIndent'
import { INDENT, indentLines } from '../core/lineIndent'
import { ZERO_WIDTH_SPACE, rangeAtUnits } from './contentDom'

/** 圖片在換算用文字中的代表字元 */
export const OBJECT_CHAR = '￼'

/** 編輯器內容轉成與 rangeAtUnits 同單位的文字：每字、每張圖片、每個換行算 1；零寬字元不算 */
export function unitText(node: Node): string {
  if (node instanceof Text) return node.data.replaceAll(ZERO_WIDTH_SPACE, '')
  if (!(node instanceof HTMLElement || node instanceof DocumentFragment)) return ''
  if (node instanceof HTMLElement) {
    if (node.dataset.assetId !== undefined) return OBJECT_CHAR
    if (node.tagName === 'BR') return '\n'
  }
  return Array.from(node.childNodes).map(unitText).join('')
}

/** 編輯器中某個位置之前的單位數 */
export function unitsAt(root: HTMLElement, container: Node, offset: number): number {
  const before = document.createRange()
  before.selectNodeContents(root)
  before.setEnd(container, offset)
  return unitText(before.cloneContents()).length
}

function insertSpaces(root: HTMLElement, at: number) {
  const range = rangeAtUnits(root, at)
  if (range.startContainer instanceof Text) range.startContainer.insertData(range.startOffset, INDENT)
  else range.insertNode(document.createTextNode(INDENT))
}

function removeChars(root: HTMLElement, at: number, count: number) {
  const range = rangeAtUnits(root, at)
  const end = rangeAtUnits(root, at + count)
  range.setEnd(end.startContainer, end.startOffset)
  range.deleteContents()
}

/** 從 at 起刪除 remove 個單位，再插入純文字 insert（不含換行） */
export function replaceUnits(root: HTMLElement, at: number, remove: number, insert: string) {
  if (remove > 0) removeChars(root, at, remove)
  if (insert === '') return
  const range = rangeAtUnits(root, at)
  if (range.startContainer instanceof Text) range.startContainer.insertData(range.startOffset, insert)
  else range.insertNode(document.createTextNode(insert))
}

/** 對選取範圍涵蓋的每一行增減行首縮排，回傳修改後的選取範圍 */
export function indentEditor(root: HTMLElement, selection: Range, direction: IndentDirection): Range {
  const start = unitsAt(root, selection.startContainer, selection.startOffset)
  const end = unitsAt(root, selection.endContainer, selection.endOffset)
  const result = indentLines(unitText(root), start, end, direction)
  for (const { at, delta } of [...result.edits].reverse()) {
    if (delta > 0) insertSpaces(root, at)
    else removeChars(root, at, -delta)
  }
  const range = rangeAtUnits(root, result.start)
  const after = rangeAtUnits(root, result.end)
  range.setEnd(after.startContainer, after.startOffset)
  return range
}
