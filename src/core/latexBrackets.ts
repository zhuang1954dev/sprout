import type { TextEdit } from './latexInput'
import { isEscaped } from './latexInput'

/** `\left` 與 `\right` 後面的括號；大括號寫成 `\{`、`\}` */
const PAIRS: Record<string, string> = { '(': ')', '[': ']', '\\{': '\\}', '|': '|' }

const LEFT = /\\left(\(|\[|\\\{|\|) *$/
const RIGHT = /^ *\\right(\)|\]|\\\}|\|)/

/** 沒有被跳脫的字元數 */
function countPlain(text: string, char: string): number {
  let count = 0
  for (let i = text.indexOf(char); i !== -1; i = text.indexOf(char, i + 1)) if (!isEscaped(text, i)) count++
  return count
}

/** 游標前是 `\left`（大括號為 `\left\`）時，補上對應的 `\right` */
function openSized(text: string, from: number, to: number, char: string): TextEdit | null {
  const before = text.slice(0, from)
  const left = char === '{' ? '\\left\\' : '\\left'
  if (!(char in PAIRS || char === '{') || !before.endsWith(left) || isEscaped(text, from - left.length)) return null
  const close = PAIRS[char === '{' ? '\\{' : char]
  return { from, to, insert: `${char}  \\right${close}`, caret: from + 2 }
}

/** 游標後面是對應的 `\right` 括號時跳過它；已經打出的 `\right`、`\` 一併去掉，不會重複 */
function skipSized(text: string, caret: number, char: string): TextEdit | null {
  const right = RIGHT.exec(text.slice(caret))
  if (!right || right[1].at(-1) !== char) return null
  const before = text.slice(0, caret)
  const typed = /(\\right)?\\?$/.exec(before)![0]
  // 只打 ) 時，裡面有還沒結束的 ( 就是一般括號，例如 \left( f(x| \right)
  if (!typed.startsWith('\\right')) {
    const inside = before
      .slice(before.lastIndexOf('\\left') + '\\left'.length)
      .replace(/^\\?./, '')
      .replace(/\\right\\?./g, '')
    const open = { ')': '(', ']': '[', '}': '{' }[char]
    const pending = open ? countPlain(inside, open) > countPlain(inside, char) : countPlain(inside, char) % 2 === 1
    if (typed === '' && pending) return null
    if (typed !== '' && char !== '}') return null
  }
  const from = caret - typed.length
  return { from, to: caret + right[0].length, insert: right[0], caret: from + right[0].length }
}

/** 輸入一個字元時的括號處理：補上結尾括號，或跳過已有的結尾括號；不需處理時為 null，照原本輸入 */
export function typeBracket(text: string, from: number, to: number, char: string): TextEdit | null {
  const sized = openSized(text, from, to, char)
  if (sized) return sized
  if (char === '{' && !isEscaped(text, from)) return { from, to, insert: '{}', caret: from + 1 }
  if (from !== to) return null
  if (char === '}' && text[from] === '}' && !isEscaped(text, from)) {
    // 還缺結尾括號時照原本輸入，例如 \frac{a{b|}
    return countPlain(text, '{') > countPlain(text, '}') ? null : { from: from + 1, to: from + 1, insert: '', caret: from + 1 }
  }
  return skipSized(text, from, char)
}

/** 按 Backspace 時，中間沒有內容的一對括號一起刪除；不需處理時為 null */
export function deleteBracketPair(text: string, caret: number): TextEdit | null {
  if (text[caret - 1] === '{' && text[caret] === '}' && !isEscaped(text, caret - 1)) {
    return { from: caret - 1, to: caret + 1, insert: '', caret: caret - 1 }
  }
  const left = LEFT.exec(text.slice(0, caret))
  const right = RIGHT.exec(text.slice(caret))
  if (!left || !right || PAIRS[left[1]] !== right[1] || isEscaped(text, left.index)) return null
  return { from: left.index, to: caret + right[0].length, insert: '', caret: left.index }
}
