import type { ShortcutCategory } from './shortcuts'
import { CATEGORY_LABELS, SHORTCUT_CATEGORIES } from './shortcuts'

/** 設定頁的段落；快捷鍵段分成五個小分類 */
export type SettingsSection = 'view' | `shortcuts.${ShortcutCategory}` | 'palette' | 'noteTypes'

export interface SettingsGroup {
  id: string
  label: string
  /** 由上往下的段落；點分類時跳到第一個 */
  sections: { id: SettingsSection; label: string }[]
}

const single = (id: 'view' | 'palette' | 'noteTypes', label: string): SettingsGroup => ({ id, label, sections: [{ id, label }] })

/** 設定頁由上往下的分類 */
export const SETTINGS_GROUPS: readonly SettingsGroup[] = [
  single('view', '畫面'),
  {
    id: 'shortcuts',
    label: '快捷鍵',
    sections: SHORTCUT_CATEGORIES.map((category) => ({ id: `shortcuts.${category}` as const, label: CATEGORY_LABELS[category] })),
  },
  single('palette', '色票'),
  single('noteTypes', '備註類型'),
]

export const SETTINGS_SECTIONS: readonly SettingsSection[] = SETTINGS_GROUPS.flatMap((group) => group.sections.map(({ id }) => id))

/** 目前看到的段落：開頭已捲到 position 或更上面的最後一段；都還沒到時為第一段 */
export function sectionAt<T>(sections: readonly { id: T; top: number }[], position: number): T | undefined {
  return (sections.findLast(({ top }) => top <= position) ?? sections[0])?.id
}
