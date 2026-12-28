import { describe, expect, it } from 'vitest'
import { insertContent } from './insertContent'
import type { Segment } from './model'

const t = (text: string): Segment => ({ type: 'text', text })
const image: Segment = { type: 'image', assetId: 'a', width: 10, height: 10 }

/** 以 | 標示游標（兩個 | 為選取範圍），回傳插入後的文字，| 為新的游標 */
function insert(marked: string, inserted: Segment[] | string): string {
  const start = marked.indexOf('|')
  const last = marked.lastIndexOf('|')
  const result = insertContent([t(marked.replaceAll('|', ''))], start, last > start ? last - 1 : start, typeof inserted === 'string' ? [t(inserted)] : inserted)
  const text = result.content.map((segment) => (segment.type === 'text' ? segment.text : '')).join('')
  return `${text.slice(0, result.caret)}|${text.slice(result.caret)}`
}

describe('insertContent', () => {
  it('一般文字：照原文插入多行，選取的內容被取代', () => {
    expect(insert('x\necho |\nz', '1\n2')).toBe('x\necho 1\n2|\nz')
    expect(insert('a|bc\nd|e', '1\n2')).toBe('a1\n2|e')
  })

  it('備註行：每一行都留在備註中，不和下一行黏在一起（#506）', () => {
    expect(insert('x\n> echo |\n> z', '1\n2')).toBe('x\n> echo 1\n> 2|\n> z')
    expect(insert('x\n> echo |', '1\n\n2')).toBe('x\n> echo 1\n> \n> 2|')
    expect(insert('> a|b', '1\n2')).toBe('> a1\n> 2|b')
    expect(insert('> a|b\n> c|d\ne', '1\n2')).toBe('> a1\n> 2|d\ne')
  })

  it('備註行：本來就以「> 」開頭的行不重複加，沒有空格的 > 是文字；游標在記號之前時不加', () => {
    expect(insert('> |\n> z', '甲\n> 乙')).toBe('> 甲\n> 乙|\n> z')
    expect(insert('> |', '甲\n>乙')).toBe('> 甲\n> >乙|')
    expect(insert('x|', '\n>乙')).toBe('x\n>乙|')
    expect(insert('|> z', '1\n2')).toBe('1\n2|> z')
  })

  it('多行區塊公式在備註中每一行補上記號', () => {
    expect(insert('> |\n> z', [{ type: 'formula', latex: 'a\nb', display: true }])).toBe('> $$a\n> b$$|\n> z')
  })

  it('錢號寫成 \\$；程式碼區塊裡照原文，備註中的程式碼區塊也留在備註中', () => {
    expect(insert('a|', '$5')).toBe('a\\$5|')
    expect(insert('```\n|\n```', '$5\n\\$6')).toBe('```\n$5\n\\$6|\n```')
    expect(insert('> ```\n> |\n> ```', '$5\n$6')).toBe('> ```\n> $5\n> $6|\n> ```')
  })

  it('圖片算一個單位，插入圖片後游標在圖片之後', () => {
    expect(insertContent([t('a'), image, t('b')], 2, 2, [t('1')])).toEqual({ content: [t('a'), image, t('1b')], caret: 3 })
    expect(insertContent([t('ab')], 1, 1, [image])).toEqual({ content: [t('a'), image, t('b')], caret: 2 })
  })
})
