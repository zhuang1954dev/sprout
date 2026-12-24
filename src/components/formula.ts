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

/** 行內公式 HTML；語法錯誤時以紅字顯示原始碼 */
export function renderFormula(latex: string): string {
  return katex.renderToString(latex, { throwOnError: false, displayMode: false, output: 'html' })
}
