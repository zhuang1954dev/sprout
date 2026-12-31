import type { CanvasTarget } from '../../core/linkSyntax'
import type { SearchQuery } from '../../core/search'
import { EMPTY_QUERY, isSearchActive } from '../../core/search'

/** 編輯中的「連結節點」：用輸入框選節點或畫布，加入到編輯區 */
export interface LinkPick {
  /** 開始時的那次編輯；整張 Markdown 為 null */
  owner: string | null
  /** 游標所在的連結目前連到哪裡 */
  current: CanvasTarget | null
  /** 顯示文字；留空時用節點或畫布名稱 */
  text: string
}

/** 下方輸入框的狀態；focusRequest 遞增時把游標移到輸入框 */
export interface SearchState {
  /** 使用中（輸入框有游標，或有關鍵字、勾選的標籤） */
  open: boolean
  query: SearchQuery
  /** 清單展開；收合時只剩輸入框 */
  expanded: boolean
  /** 標籤選單開啟中：暫時取代清單 */
  tagMenu: boolean
  /** 清單中目前的那一列；沒有指定時為第一個可以使用的 */
  activeRow: string | null
  /** 跳轉過的節點或關聯線；修改關鍵字後重設 */
  visitedId: string | null
  /** 每次跳轉遞增，畫面重新移到該項目 */
  jump: number
  focusRequest: number
  /** 使用「連結節點」中；一般的搜尋為 null */
  link: LinkPick | null
}

export const CLOSED_SEARCH: SearchState = {
  open: false,
  query: EMPTY_QUERY,
  expanded: true,
  tagMenu: false,
  activeRow: null,
  visitedId: null,
  jump: 0,
  focusRequest: 0,
  link: null,
}

/** 結束搜尋；保留 focusRequest，游標不會再移到輸入框 */
export function withClosed(state: SearchState): SearchState {
  return { ...CLOSED_SEARCH, focusRequest: state.focusRequest }
}

/** 修改關鍵字或標籤：展開清單，從第一個符合的項目重新開始 */
export function withQuery(state: SearchState, query: SearchQuery): SearchState {
  return { ...state, open: true, query, expanded: true, activeRow: null, visitedId: null }
}

/** 開始「連結節點」：輸入框清空並取得游標 */
export function withLinkPick(state: SearchState, link: LinkPick): SearchState {
  return { ...CLOSED_SEARCH, open: true, link, focusRequest: state.focusRequest + 1 }
}

/** 切換畫布（sameFile）或開啟其他檔案後：保留關鍵字並馬上列出結果；標籤屬於檔案，開啟其他檔案時取消勾選 */
export function searchInOtherCanvas(state: SearchState, sameFile: boolean): SearchState {
  const query = sameFile ? state.query : { ...state.query, tagIds: [] }
  return state.open && !state.link && isSearchActive(query) ? { ...withQuery(state, query), tagMenu: false } : withClosed(state)
}
