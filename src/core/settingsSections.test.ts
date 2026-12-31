import { describe, expect, it } from 'vitest'
import { sectionAt, SETTINGS_GROUPS, SETTINGS_SECTIONS } from './settingsSections'

describe('settingsSections', () => {
  it('由上往下為畫面、快捷鍵（五個小分類）、色票、備註類型', () => {
    expect(SETTINGS_GROUPS.map((group) => group.label)).toEqual(['畫面', '快捷鍵', '色票', '備註類型'])
    expect(SETTINGS_GROUPS[1].sections.map((section) => section.label)).toEqual(['節點', '選取與檢視', '收合', '編輯文字', '一般'])
    expect(SETTINGS_SECTIONS).toHaveLength(8)
  })

  it('目前看到的段落為開頭已捲過的最後一段', () => {
    const sections = [
      { id: 'a', top: 0 },
      { id: 'b', top: 300 },
      { id: 'c', top: 900 },
    ]
    expect(sectionAt(sections, -20)).toBe('a')
    expect(sectionAt(sections, 299)).toBe('a')
    expect(sectionAt(sections, 300)).toBe('b')
    expect(sectionAt(sections, 5000)).toBe('c')
    expect(sectionAt([], 0)).toBeUndefined()
  })
})
