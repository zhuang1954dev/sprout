import { describe, expect, it } from 'vitest'
import { applyTextStyle, beforeOpenTags, deleteKeepingTags, removeEmptyTextStyles, styledBackspace } from './textStyleEdit'

const OBJ = '￼'
const apply = (text: string, start: number, end: number, patch: Parameters<typeof applyTextStyle>[3]) =>
  applyTextStyle(text, start, end, patch, OBJ)
const red = '<span style="color:#e03131">'

describe('applyTextStyle', () => {
  it('選取的字加上標籤，選取範圍仍是同樣的字', () => {
    const result = apply('甲重點乙', 1, 3, { color: '#e03131' })
    expect(result.text).toBe(`甲${red}重點</span>乙`)
    expect(result.text.slice(result.start, result.end)).toBe('重點')
  })

  it('同一段同時設兩項時合成一個標籤；再設定時覆蓋該項', () => {
    const once = apply(`甲${red}重點</span>乙`, 29, 31, { fontSize: 20 })
    expect(once.text).toBe('甲<span style="color:#e03131;font-size:20px">重點</span>乙')
    const again = apply(once.text, once.start, once.end, { color: '#1971c2' })
    expect(again.text).toBe('甲<span style="color:#1971c2;font-size:20px">重點</span>乙')
  })

  it('只選標籤內的一部分時拆成兩段', () => {
    const result = apply(`${red}重點</span>`, 28, 29, { fontSize: 24 })
    expect(result.text).toBe('<span style="color:#e03131;font-size:24px">重</span><span style="color:#e03131">點</span>')
  })

  it('「預設」移除該項；兩項都沒有時移除標籤、保留文字', () => {
    const result = apply(`甲${red}重點</span>乙`, 29, 31, { color: undefined })
    expect(result.text).toBe('甲重點乙')
    expect(result.text.slice(result.start, result.end)).toBe('重點')
  })

  it('選取跨行時每行各自一個標籤，換行、圖片與公式不放進標籤', () => {
    expect(apply('甲\n乙', 0, 3, { color: '#e03131' }).text).toBe(`${red}甲</span>\n${red}乙</span>`)
    expect(apply(`甲${OBJ}乙`, 0, 3, { color: '#e03131' }).text).toBe(`${red}甲</span>${OBJ}${red}乙</span>`)
    expect(apply('甲$x$乙', 0, 5, { color: '#e03131' }).text).toBe(`${red}甲</span>$x$${red}乙</span>`)
    expect(apply('甲\n> 備註', 0, 6, { color: '#e03131' }).text).toBe(`${red}甲</span>\n> ${red}備註</span>`)
  })

  it('可以和其他行內格式並用；碰到程式碼時整段一起套用', () => {
    expect(apply('**重點**', 2, 4, { color: '#e03131' }).text).toBe(`**${red}重點</span>**`)
    expect(apply('甲`ab`', 3, 4, { color: '#e03131' }).text).toBe(`甲${red}\`ab\`</span>`)
  })

  it('沒有選到字時不改變', () => {
    expect(apply('甲乙', 1, 1, { color: '#e03131' }).text).toBe('甲乙')
  })
})

describe('removeEmptyTextStyles', () => {
  it('移除沒有內容的標籤，包含刪空之後的外層', () => {
    expect(removeEmptyTextStyles(`甲${red}</span>乙`)).toBe('甲乙')
    expect(removeEmptyTextStyles(`${red}<span style="font-size:20px"></span></span>`)).toBe('')
    const kept = `${red}甲</span>`
    expect(removeEmptyTextStyles(kept)).toBe(kept)
  })
})

describe('deleteKeepingTags', () => {
  const text = `甲${red}重點</span>乙`
  const del = (caret: number, backward: boolean) => deleteKeepingTags(text, caret, caret, backward)

  it('游標在標籤後按 Backspace：刪掉標籤前的字', () => {
    expect(del(29, true)).toEqual({ edits: [{ at: 0, remove: 1, insert: '' }], caret: 28 })
    expect(del(38, true)).toEqual({ edits: [{ at: 30, remove: 1, insert: '' }], caret: 37 })
  })

  it('游標在標籤前按 Delete：刪掉標籤後的字', () => {
    expect(del(1, false)).toEqual({ edits: [{ at: 29, remove: 1, insert: '' }], caret: 1 })
    expect(del(31, false)).toEqual({ edits: [{ at: 38, remove: 1, insert: '' }], caret: 31 })
  })

  it('要刪的字緊鄰標籤時也由這裡刪，標籤留著', () => {
    expect(del(1, true)).toEqual({ edits: [{ at: 0, remove: 1, insert: '' }], caret: 0 })
    expect(del(30, true)).toEqual({ edits: [{ at: 29, remove: 1, insert: '' }], caret: 29 })
    expect(del(39, true)).toEqual({ edits: [{ at: 38, remove: 1, insert: '' }], caret: 38 })
  })

  it('離標籤遠的字照一般刪除；沒有標籤時照一般刪除', () => {
    expect(deleteKeepingTags(`甲乙丙${red}a</span>`, 2, 2, true)).toBeNull()
    expect(deleteKeepingTags('甲乙', 1, 1, true)).toBeNull()
  })

  it('越過標籤後沒有字時不改變', () => {
    expect(deleteKeepingTags(`${red}a</span>`, 28, 28, true)).toEqual({ edits: [], caret: 28 })
    expect(deleteKeepingTags(`${red}a</span>`, 29, 29, false)).toEqual({ edits: [], caret: 29 })
  })

  it('有選取時只刪標籤以外的字', () => {
    expect(deleteKeepingTags(text, 0, 30, true)).toEqual({
      edits: [
        { at: 0, remove: 1, insert: '' },
        { at: 29, remove: 1, insert: '' },
      ],
      caret: 0,
    })
  })
})

describe('styledBackspace', () => {
  const open = '<span style="color:#e53e3e">'
  const text = `標題\n> ${open}重點</span>`

  it('游標在備註行開頭標籤之後：移除 `> `，保留標籤', () => {
    const at = text.indexOf('重')
    expect(beforeOpenTags(text, at)).toBe(5)
    expect(styledBackspace(text, at, at)).toEqual({ edits: [{ at: 3, remove: 2, insert: '' }], caret: 3 })
  })

  it('不是備註行時照保留標籤刪除前一個字', () => {
    const plain = `甲${open}重點</span>`
    const at = plain.indexOf('重')
    expect(styledBackspace(plain, at, at)).toEqual({ edits: [{ at: 0, remove: 1, insert: '' }], caret: at - 1 })
  })
})
