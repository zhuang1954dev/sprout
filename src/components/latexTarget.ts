import type { TextEdit } from '../core/latexInput'
import type { EditKind } from '../core/editStep'
import type { ContentEditorActions } from './contentEditor'

/** 可以輸入 LaTeX 的地方：輸入框或節點編輯區；位置都是在 text 中的位移 */
export interface LatexTarget {
  element: HTMLElement
  text: () => string
  selection: () => [number, number]
  /** 套用修改並移動游標；沒有改變文字時只移動游標 */
  apply: (edit: TextEdit, kind: EditKind) => void
  /** 自動完成清單對齊的位置；start 為指令開頭 */
  anchor: (start: number, end: number) => DOMRect
  /** 清單不可以蓋住的下緣（編輯面板底部那一列的上緣）；沒有時為畫面下緣 */
  bottom?: () => number | undefined
}

/** 影響文字位置的樣式 */
const MIRRORED = ['boxSizing', 'width', 'padding', 'borderWidth', 'borderStyle', 'font', 'letterSpacing', 'whiteSpace', 'overflowWrap', 'tabSize'] as const

/** 輸入框中 [start, end) 的文字在畫面上的位置：以相同樣式的隱藏元素量測 */
function textareaRect(el: HTMLTextAreaElement, start: number, end: number): DOMRect {
  const mirror = document.createElement('div')
  const style = getComputedStyle(el)
  for (const name of MIRRORED) mirror.style[name] = style[name]
  // 扣掉捲軸佔的寬度，換行位置才會相同
  mirror.style.boxSizing = 'border-box'
  mirror.style.width = `${el.clientWidth + parseFloat(style.borderLeftWidth) + parseFloat(style.borderRightWidth)}px`
  Object.assign(mirror.style, { position: 'fixed', top: '0', left: '0', visibility: 'hidden' })
  const mark = document.createElement('span')
  mark.textContent = el.value.slice(start, end)
  mirror.append(el.value.slice(0, start), mark, el.value.slice(end))
  document.body.append(mirror)
  const rect = mark.getBoundingClientRect()
  mirror.remove()
  const box = el.getBoundingClientRect()
  return new DOMRect(box.left + rect.left, box.top + rect.top - el.scrollTop, rect.width, rect.height)
}

/** 輸入框；以瀏覽器的編輯指令修改，保留瀏覽器的復原紀錄 */
export function textareaTarget(el: HTMLTextAreaElement): LatexTarget {
  return {
    element: el,
    text: () => el.value,
    selection: () => [el.selectionStart, el.selectionEnd],
    apply({ from, to, insert, caret }) {
      el.focus()
      el.setSelectionRange(from, to)
      if (insert !== '') document.execCommand('insertText', false, insert)
      else if (from !== to) document.execCommand('delete')
      el.setSelectionRange(caret, caret)
    },
    anchor: (start, end) => textareaRect(el, start, end),
  }
}

/** 節點或編輯面板的編輯區 */
export function contentTarget(el: HTMLElement, actions: ContentEditorActions): LatexTarget {
  return {
    element: el,
    text: actions.text,
    selection: actions.selection,
    apply: actions.applyEdit,
    anchor: actions.rectOf,
    bottom: () => el.closest('[data-panel="edit"]')?.querySelector('[data-panel-foot]')?.getBoundingClientRect().top,
  }
}
