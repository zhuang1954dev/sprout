import { formulaAt } from './latexContext'
import { noteLineRanges } from './noteLineEdit'

/** 編輯中正在做的事：決定編輯面板底部那一列的內容 */
export type EditPlace = 'typing' | 'selection' | 'note' | 'formula'

/** 依編輯器的文字與選取範圍（編輯器單位）判斷：在公式裡時為公式，有選取文字時為選取，游標在備註行時為備註，其餘為打字 */
export function editPlaceOf(text: string, start: number, end: number): EditPlace {
  if (formulaAt(text, start, end)) return 'formula'
  if (start !== end) return 'selection'
  return noteLineRanges(text).some(({ line }) => start >= line[0] && start <= line[1]) ? 'note' : 'typing'
}
