import { describe, expect, it } from 'vitest'
import type { NoteConvertMode } from '../core/noteLines'
import { plainText } from '../core/content'
import { convertDocumentNote, insertDocumentNote } from './documentEdit'
import { parseMarkdownDoc } from './markdownDoc'

/** | 為游標或選取範圍的兩端 */
function parse(marked: string) {
  const [a, b, c] = marked.split('|')
  return { text: a + b + (c ?? ''), start: a.length, end: c === undefined ? a.length : a.length + b.length }
}
const apply = (text: string, change: ReturnType<typeof convertDocumentNote>) =>
  change && `${text.slice(0, change.from)}${change.insert}${text.slice(change.to)}`

describe('insertDocumentNote', () => {
  const insert = (marked: string) => {
    const { text, start } = parse(marked)
    const change = insertDocumentNote(text, start)
    const result = apply(text, change)!
    return `${result.slice(0, change.caret)}|${result.slice(change.caret)}`
  }

  it('加在游標所在節點的內容最後', () => {
    expect(insert('# 甲\n\n## 乙|\n\n說明\n\n## 丙\n')).toBe('# 甲\n\n## 乙\n\n說明\n\n> |\n\n## 丙\n')
  })

  it('已經有備註時接在下一行', () => {
    expect(insert('# 甲|\n\n> 一\n')).toBe('# 甲\n\n> 一\n> |\n')
  })

  it('清單項目的備註依項目縮排', () => {
    expect(insert('# 甲\n\n- 乙\n  - 丙|\n- 丁')).toBe('# 甲\n\n- 乙\n  - 丙\n\n    > |\n- 丁')
  })

  it('程式碼區塊中的 # 不是下一個節點', () => {
    expect(insert('# 甲|\n\n```\n# 註解\n```\n')).toBe('# 甲\n\n```\n# 註解\n```\n\n> |\n')
  })
})

describe('convertDocumentNote', () => {
  const convert = (marked: string, mode: NoteConvertMode) => {
    const { text, start, end } = parse(marked)
    return apply(text, convertDocumentNote(text, start, end, mode))
  }

  it('以下轉為備註：到同一個節點的內容最後', () => {
    const result = convert('# 甲\n\n## 乙\n\n|一\n\n二\n\n## 丙\n', 'below')!
    expect(result).toBe('# 甲\n\n## 乙\n\n> 一\n>\n> 二\n\n## 丙\n')
    const tree = parseMarkdownDoc(result, [])!
    expect(tree.children).toHaveLength(2)
    expect(plainText(tree.children[0].note!)).toBe('一\n\n二')
  })

  it('段落到空行為止；選取的行只轉那幾行', () => {
    expect(convert('# 甲\n\n|一\n二\n\n三', 'paragraph')).toBe('# 甲\n\n> 一\n> 二\n\n三')
    expect(convert('# 甲\n\n|一|\n二', 'line')).toBe('# 甲\n\n> 一\n二')
  })

  it('節點的第一行不轉', () => {
    expect(convert('# 甲\n\n|## 乙|\n\n一', 'line')).toBeNull()
    expect(convert('# 甲|\n一', 'below')).toBe('# 甲\n> 一')
  })
})
