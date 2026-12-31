import { describe, expect, it } from 'vitest'
import { CLOSED_SEARCH, searchInOtherCanvas, withQuery } from './searchState'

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
    expect(searchInOtherCanvas({ ...searching, query: { keyword: '', tagIds: ['t1'] } }, false)).toBe(CLOSED_SEARCH)
  })
})
