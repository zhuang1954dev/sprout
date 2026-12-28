import { describe, expect, it } from 'vitest'
import type { Segment } from './model'
import { convertToTable } from './tableConvert'

const text = (value: string): Segment => ({ type: 'text', text: value })
const convert = (value: string, first = 0, last = value.split('\n').length - 1) => {
  const result = convertToTable([text(value)], first, last)
  return result && result.content.map((segment) => (segment.type === 'text' ? segment.text : '[圖片]')).join('')
}

describe('convertToTable', () => {
  it('每行一列、依空格切成儲存格，第一列為標題', () => {
    expect(convert('項目 數量\n蘋果 3')).toBe('| 項目 | 數量 |\n|---|---|\n| 蘋果 | 3 |')
  })

  it('連續空格、全形空格與 Tab 只算一個分隔，行首行尾的空白不算', () => {
    expect(convert('  a   b　c\td \n1 2 3 4')).toBe('| a | b | c | d |\n|---|---|---|---|\n| 1 | 2 | 3 | 4 |')
  })

  it('公式、連結與行內格式中的空格不切開', () => {
    expect(convert('$S + T$ [會議 記錄](https://a.b) **粗 體** `x y`')).toBe(
      '| $S + T$ | [會議 記錄](https://a.b) | **粗 體** | `x y` |\n|---|---|---|---|',
    )
  })

  it('原有的 | 改寫為 \\|；公式中的與已跳脫的不變', () => {
    expect(convert('a|b $|x|$ c\\|d')).toBe('| a\\|b | $|x|$ | c\\|d |\n|---|---|---|')
  })

  it('各列格數不同時補空白', () => {
    expect(convert('項目 數量\n青 蘋果 3\n梨')).toBe('| 項目 | 數量 | |\n|---|---|---|\n| 青 | 蘋果 | 3 |\n| 梨 | | |')
  })

  it('只轉換選取的行，空行略過，游標在表格最後一列行尾', () => {
    const result = convertToTable([text('前\na b\n\n1 2\n後')], 1, 3)!
    const expected = '前\n| a | b |\n|---|---|\n| 1 | 2 |'
    expect(result.content).toEqual([text(`${expected}\n後`)])
    expect(result.caret).toBe(expected.length)
  })

  it('都是備註行時保留 >；混合時不轉換', () => {
    expect(convert('> a b\n> \n> 1 2')).toBe('> | a | b |\n> |---|---|\n> | 1 | 2 |')
    expect(convert('a b\n> 1 2')).toBeNull()
  })

  it('沒有文字或已經是表格時不轉換', () => {
    expect(convert(' \n')).toBeNull()
    expect(convert('> ')).toBeNull()
    expect(convert('| a | b |\n|---|---|\n| 1 | 2 |')).toBeNull()
    expect(convert('> | a |\n> |---|')).toBeNull()
  })

  it('圖片留在所在的儲存格', () => {
    const image: Segment = { type: 'image', assetId: 'x', width: 40, height: 40 }
    expect(convertToTable([text('圖 '), image, text('說明 b')], 0, 0)!.content).toEqual([
      text('| 圖 | '),
      image,
      text('說明 | b |\n|---|---|---|'),
    ])
  })
})
