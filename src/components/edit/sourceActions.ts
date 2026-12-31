import type { ShortcutAction } from '../../core/shortcuts'
import type { InputEditor } from '../editorBridge'
import { NOTE_CONVERT_ACTIONS } from '../editorBridge'
import { formatMarker } from '../inlineFormats'

/** 在原始碼區執行「編輯中」情境裡修改文字的動作（線上的輸入框也由此移到面板執行，換行除外）；不是修改文字的動作時回傳 false */
export function runSourceAction(editor: InputEditor & { newLine?(autoNumber: boolean): void }, action: ShortcutAction, autoNumber = false): boolean {
  const marker = formatMarker(action)
  if (marker) {
    editor.wrap?.(marker)
    return true
  }
  const convert = NOTE_CONVERT_ACTIONS[action]
  if (convert) {
    editor.convertNote?.(convert)
    return true
  }
  switch (action) {
    case 'newLine':
      editor.newLine?.(autoNumber)
      return true
    case 'indent':
    case 'outdent':
      editor.indent(action)
      return true
    case 'insertLink':
      editor.insertUrl?.()
      return true
    case 'convertTable':
      editor.convertTable?.()
      return true
    case 'codeBlock':
      editor.insertCodeBlock?.()
      return true
    case 'insertNote':
      editor.insertNote?.()
      return true
    default:
      return false
  }
}
