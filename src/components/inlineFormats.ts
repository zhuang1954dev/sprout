import type { ShortcutAction } from '../core/shortcuts'
import type { IconName } from './Icon'

/** 行內格式：編輯面板工具列的按鈕與快捷鍵共用 */
export const INLINE_FORMATS: { action: ShortcutAction; icon: IconName; label: string; marker: string }[] = [
  { action: 'bold', icon: 'bold', label: '粗體', marker: '**' },
  { action: 'italic', icon: 'italic', label: '斜體', marker: '*' },
  { action: 'strike', icon: 'strike', label: '刪除線', marker: '~~' },
  { action: 'code', icon: 'code', label: '程式碼', marker: '`' },
]

/** 行內格式動作的記號；不是行內格式時回傳 undefined */
export function formatMarker(action: ShortcutAction | undefined): string | undefined {
  return INLINE_FORMATS.find((format) => format.action === action)?.marker
}
