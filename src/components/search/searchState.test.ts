import { describe, expect, it } from 'vitest'
import { CLOSED_SEARCH, searchInOtherCanvas, withClosed, withLinkPick, withQuery } from './searchState'

const searching = { ...withQuery(CLOSED_SEARCH, { keyword: '收合', tagIds: ['t1'] }), expanded: false, activeRow: 'node:a', visitedId: 'a' }

describe('searchInOtherCanvas', () => {
  it('同一個檔案切換畫布：保留關鍵字與標籤，重新列出清單', () => {
    expect(searchInOtherCanvas(searching, true)).toMatchObject({
      open: true,
      query: { keyword: '收合', tagIds: ['t1'] },
      expanded: true,
      activeRow: null,
      visitedId: null,
    })
  })

  it('開啟其他檔案：保留關鍵字，取消勾選的標籤', () => {
    expect(searchInOtherCanvas(searching, false).query).toEqual({ keyword: '收合', tagIds: [] })
  })

  it('開啟其他檔案時只勾選標籤：結束搜尋', () => {
    expect(searchInOtherCanvas({ ...searching, query: { keyword: '', tagIds: ['t1'] } }, false)).toEqual(CLOSED_SEARCH)
  })
})

describe('withLinkPick', () => {
  const picking = withLinkPick(searching, { owner: 's', current: null, text: '訪談' })

  it('輸入框清空，並取得游標', () => {
    expect(picking).toMatchObject({ open: true, query: { keyword: '', tagIds: [] }, focusRequest: searching.focusRequest + 1 })
  })

  it('換到其他畫布時結束', () => {
    expect(searchInOtherCanvas(withQuery(picking, { keyword: 'a', tagIds: [] }), true)).toEqual(withClosed(picking))
  })
})

describe('withClosed', () => {
  it('清除搜尋；focusRequest 不變，游標不會移到輸入框', () => {
    expect(withClosed({ ...searching, focusRequest: 3 })).toEqual({ ...CLOSED_SEARCH, focusRequest: 3 })
  })
})
