import type { AutoNumberResult } from './autoNumber'
import type { Mark, MarkPair } from './inlineMarks'
import { markPairs } from './inlineMarks'
import { formulaRanges } from './plainTextFormula'

/** 編輯器文字中的格式記號配對（記號不跨圖片 objectChar、不在公式中） */
function pairsOf(text: string, objectChar: string): MarkPair[] {
  const result: MarkPair[] = []
  let from = 0
  for (const piece of text.split(objectChar)) {
    let start = 0
    for (const [a, b] of [...formulaRanges(piece), [piece.length, piece.length] as [number, number]]) {
      const shift = from + start
      for (const { mark, open, close } of markPairs(piece.slice(start, a))) {
        result.push({ mark, open: [open[0] + shift, open[1] + shift], close: [close[0] + shift, close[1] + shift] })
      }
      start = b
    }
    from += piece.length + 1
  }
  return result
}

/**
 * 游標或選取範圍 [start, end] 位於該格式內時，移除該格式的一組記號（最內層的那一組）：
 * 游標在記號之間、只選了記號內的文字、或連記號一起選都算在格式內。
 * 例：游標在 `**重點**` 中按粗體變成 `重點`；游標在 `***重點***` 中按斜體變成 `**重點**`。
 * 不在該格式內時回傳 null（照現行加上記號）；游標與選取範圍仍對著原本的字
 */
export function removeFormatAt(text: string, start: number, end: number, mark: Mark, objectChar: string): (AutoNumberResult & { end: number }) | null {
  const inside = (pair: MarkPair) =>
    start === end
      ? pair.open[1] <= start && start <= pair.close[0]
      : pair.open[0] <= start && end <= pair.close[1] && start < pair.close[0] && end > pair.open[1]
  const pair = pairsOf(text, objectChar)
    .filter((candidate) => candidate.mark === mark && inside(candidate))
    .sort((a, b) => b.open[0] - a.open[0])[0]
  if (!pair) return null
  const openLength = pair.open[1] - pair.open[0]
  const closeLength = pair.close[1] - pair.close[0]
  /** 移除記號後的位置：落在記號裡的移到記號原本的位置 */
  const shift = (at: number) => {
    let next = at
    if (at >= pair.close[1]) next -= closeLength
    else if (at > pair.close[0]) next -= at - pair.close[0]
    if (at >= pair.open[1]) next -= openLength
    else if (at > pair.open[0]) next -= at - pair.open[0]
    return next
  }
  return {
    edits: [
      { at: pair.open[0], remove: openLength, insert: '' },
      { at: pair.close[0], remove: closeLength, insert: '' },
    ],
    caret: shift(start),
    end: shift(end),
  }
}
