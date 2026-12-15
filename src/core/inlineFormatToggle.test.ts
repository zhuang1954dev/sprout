import { describe, expect, it } from 'vitest'
import { removeFormatAt } from './inlineFormatToggle'

const OBJ = '\ufffc'

/** 套用結果，回傳新文字與選取的字 */
function toggle(text: string, start: number, end: number, mark: Parameters<typeof removeFormatAt>[3]) {
  const result = removeFormatAt(text, start, end, mark, OBJ)
  if (!result) return null
  let next = text
  for (const { at, remove } of [...result.edits].reverse()) next = next.slice(0, at) + next.slice(at + remove)
  return { text: next, selected: next.slice(result.caret, result.end), caret: result.caret }
}

describe('removeFormatAt', () => {
  it('游標在格式中間、沒有選取：移除記號，游標留在原本的字旁', () => {
    expect(toggle('甲**重點**乙', 4, 4, 'bold')).toEqual({ text: '甲重點乙', selected: '', caret: 2 })
  })

  it('只選了記號內的文字', () => {
    expect(toggle('**重點**', 2, 4, 'bold')).toEqual({ text: '重點', selected: '重點', caret: 0 })
  })

  it('連記號一起選', () => {
    expect(toggle('**重點**', 0, 6, 'bold')).toEqual({ text: '重點', selected: '重點', caret: 0 })
  })

  it('粗斜體重疊時只移除對應的一組記號', () => {
    expect(toggle('***重點***', 4, 4, 'italic')?.text).toBe('**重點**')
    expect(toggle('***重點***', 4, 4, 'bold')?.text).toBe('*重點*')
  })

  it('斜體、刪除線、程式碼', () => {
    expect(toggle('*斜*', 1, 1, 'italic')?.text).toBe('斜')
    expect(toggle('~~刪~~', 2, 3, 'strike')?.text).toBe('刪')
    expect(toggle('`碼`', 1, 2, 'code')?.text).toBe('碼')
  })

  it('含文字色標籤時照樣配對', () => {
    expect(toggle('**<span style="color:#e03131">重點</span>**', 30, 30, 'bold')?.text).toBe('<span style="color:#e03131">重點</span>')
  })

  it('不在該格式內時回傳 null', () => {
    expect(toggle('甲**重點**', 0, 1, 'bold')).toBeNull()
    expect(toggle('甲**重點**', 0, 4, 'bold')).toBeNull()
    expect(toggle('**重點**', 3, 3, 'italic')).toBeNull()
    expect(toggle('重點', 1, 1, 'bold')).toBeNull()
  })

  it('游標在記號外側時不算在格式內', () => {
    expect(toggle('**重點**', 0, 0, 'bold')).toBeNull()
    expect(toggle('**重點**', 6, 6, 'bold')).toBeNull()
  })

  it('記號不跨圖片', () => {
    expect(toggle(`**甲${OBJ}乙**`, 2, 2, 'bold')).toBeNull()
  })
})
