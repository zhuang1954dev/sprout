import type { SearchQuery } from '../core/search'
import { EMPTY_QUERY } from '../core/search'

/** 搜尋列的狀態：開關、條件、目前跳到的項目；focusRequest 遞增時把游標移到搜尋框，tagMenuRequest 遞增時打開標籤選單 */
export interface SearchState {
  open: boolean
  query: SearchQuery
  currentId: string | null
  focusRequest: number
  tagMenuRequest: number
}

export const CLOSED_SEARCH: SearchState = { open: false, query: EMPTY_QUERY, currentId: null, focusRequest: 0, tagMenuRequest: 0 }
