import katex from 'katex'
import 'katex/dist/katex.min.css'

let fontsLoaded: Promise<void> | null = null

/** 載入所有公式字型；只載入一次，個別字型載入失敗時略過 */
export function loadFormulaFonts(): Promise<void> {
  if (!document.fonts) return Promise.resolve()
  return (fontsLoaded ??= Promise.allSettled(
    [...document.fonts].filter((font) => font.family.includes('KaTeX')).map((font) => font.load()),
  ).then(() => undefined))
}

/** 公式 HTML（display 為區塊公式）；語法錯誤時以紅字顯示原始碼 */
export function renderFormula(latex: string, display = false): string {
  return katex.renderToString(latex, { throwOnError: false, displayMode: display, output: 'html' })
}

/** 指令預覽的字級：矩陣等有兩行的縮小，按鈕與清單的一列才放得下 */
export const previewTextSize = (name: string) => (name.startsWith('\\begin') || name === '\\dfrac' ? 'text-11 [&_.katex]:text-11' : 'text-13')

/** 編輯中的公式 HTML：空的格子以小方框表示；還沒打完、不成立時以淡色顯示原始碼 */
export function renderDraftFormula(latex: string, display = false): string {
  const options = { displayMode: display, output: 'html', throwOnError: true } as const
  for (const source of [latex.trim() ? latex.replace(/\{\s*\}/g, '{\\scriptsize\\square}') : '\\scriptsize\\square', latex]) {
    try {
      return katex.renderToString(source, options)
    } catch {
      // 換成方框後不成立（例如 \text{}）時用原本的公式，再不成立就顯示原始碼
    }
  }
  const text = document.createElement('span')
  text.className = 'font-serif italic text-faint'
  text.textContent = latex
  return text.outerHTML
}
