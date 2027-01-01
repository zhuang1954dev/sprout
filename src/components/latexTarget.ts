import type { TextEdit } from '../core/latexInput'
import type { EditKind } from '../core/editStep'
import type { ContentEditorActions } from './contentEditor'
import { isMobile } from './mobile'

/** 可以輸入 LaTeX 的地方；位置都是在 text 中的位移 */
export interface LatexTarget {
  element: HTMLElement
  text: () => string
  selection: () => [number, number]
  /** 套用修改並移動游標；沒有改變文字時只移動游標 */
  apply: (edit: TextEdit, kind: EditKind) => void
  /** 自動完成清單對齊的位置；start 為指令開頭 */
  anchor: (start: number, end: number) => DOMRect
  /** 清單不可以蓋住的下緣（手機編輯面板功能列的上緣）；沒有時為畫面下緣 */
  bottom?: () => number | undefined
}

/** 節點、編輯面板或整張 Markdown 的編輯區 */
export function contentTarget(el: HTMLElement, actions: ContentEditorActions): LatexTarget {
  return {
    element: el,
    text: actions.text,
    selection: actions.selection,
    apply: actions.applyEdit,
    anchor: actions.rectOf,
    bottom: () => (isMobile() ? el.closest('[data-panel="edit"]')?.querySelector('[data-panel-foot]')?.getBoundingClientRect().top : undefined),
  }
}
