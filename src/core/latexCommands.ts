/** 指令的類別，也是編輯面板底部那一列的按鈕 */
export type LatexCategory = 'structure' | 'greek' | 'operator' | 'relation' | 'arrow' | 'font'

/** 按鈕的順序 */
export const LATEX_CATEGORIES: readonly LatexCategory[] = ['structure', 'greek', 'operator', 'relation', 'arrow', 'font']

export const LATEX_CATEGORY_LABELS: Record<LatexCategory, string> = {
  structure: '結構',
  greek: '希臘字母',
  operator: '運算',
  relation: '關係',
  arrow: '箭頭',
  font: '字型',
}

/** 插入的內容與各格的位置（在 text 中的位移，由前到後）；沒有格時游標放在 text 之後 */
export interface LatexTemplate {
  text: string
  slots: number[]
}

export interface LatexCommand {
  /** 輸入時比對的文字，例如 `\frac`；上下標為 `^`、`_`，只出現在展開的符號 */
  name: string
  category: LatexCategory
  template: LatexTemplate
  description: string
  /** 預覽用的 LaTeX，例如 `\frac{a}{b}` */
  preview: string
}

/** 範本中的格 */
const SLOT = '□'

function parseTemplate(source: string): LatexTemplate {
  const parts = source.split(SLOT)
  const slots: number[] = []
  let length = 0
  for (const part of parts.slice(0, -1)) {
    length += part.length
    slots.push(length)
  }
  return { text: parts.join(''), slots }
}

/** 名稱、說明、範本（省略時同名稱）、預覽（省略時同名稱） */
type Row = [name: string, description: string, template?: string, preview?: string]

const matrix = (name: string, description: string): Row => [
  `\\begin{${name}}`,
  description,
  `\\begin{${name}} □ \\end{${name}}`,
  `\\begin{${name}} a & b \\\\ c & d \\end{${name}}`,
]

const font = (name: string, description: string, sample: string): Row => [name, description, `${name}{□}`, `${name}{${sample}}`]

const ROWS: Record<LatexCategory, Row[]> = {
  structure: [
    ['\\frac', '分數', '\\frac{□}{□}', '\\frac{a}{b}'],
    ['\\dfrac', '分數（大）', '\\dfrac{□}{□}', '\\dfrac{a}{b}'],
    ['\\tfrac', '分數（小）', '\\tfrac{□}{□}', '\\tfrac{a}{b}'],
    ['^', '上標', '^{□}', 'x^{a}'],
    ['_', '下標', '_{□}', 'x_{a}'],
    ['\\sqrt', '根號', '\\sqrt{□}', '\\sqrt{a}'],
    ['\\sqrt[]', 'n 次根號', '\\sqrt[□]{□}', '\\sqrt[n]{a}'],
    ['\\binom', '二項式係數', '\\binom{□}{□}', '\\binom{n}{k}'],
    ['\\int', '積分', '\\int_{□}^{□}', '\\int_{a}^{b}'],
    ['\\iint', '二重積分', '\\iint_{□}', '\\iint_{D}'],
    ['\\iiint', '三重積分', '\\iiint_{□}', '\\iiint_{V}'],
    ['\\oint', '封閉路徑積分', '\\oint_{□}', '\\oint_{C}'],
    ['\\sum', '總和', '\\sum_{□}^{□}', '\\sum_{i=1}^{n}'],
    ['\\prod', '連乘積', '\\prod_{□}^{□}', '\\prod_{i=1}^{n}'],
    ['\\lim', '極限', '\\lim_{□}', '\\lim_{x \\to 0}'],
    ['\\left(', '小括號（隨內容變高）', '\\left( □ \\right)', '\\left( a \\right)'],
    ['\\left[', '中括號（隨內容變高）', '\\left[ □ \\right]', '\\left[ a \\right]'],
    ['\\left\\{', '大括號（隨內容變高）', '\\left\\{ □ \\right\\}', '\\left\\{ a \\right\\}'],
    ['\\left|', '絕對值（隨內容變高）', '\\left| □ \\right|', '\\left| a \\right|'],
    matrix('pmatrix', '矩陣（小括號）'),
    matrix('bmatrix', '矩陣（中括號）'),
    matrix('vmatrix', '行列式'),
    matrix('matrix', '矩陣（沒有括號）'),
    ['\\begin{cases}', '分段函數', '\\begin{cases} □ \\end{cases}', '\\begin{cases} a \\\\ b \\end{cases}'],
  ],
  greek: [
    ...[
      'alpha', 'beta', 'gamma', 'delta', 'epsilon', 'varepsilon', 'zeta', 'eta', 'theta', 'vartheta', 'iota', 'kappa',
      'lambda', 'mu', 'nu', 'xi', 'pi', 'rho', 'sigma', 'tau', 'upsilon', 'phi', 'varphi', 'chi', 'psi', 'omega',
    ].map((name): Row => [`\\${name}`, `希臘字母 ${name}`]),
    ...['Gamma', 'Delta', 'Theta', 'Lambda', 'Xi', 'Pi', 'Sigma', 'Upsilon', 'Phi', 'Psi', 'Omega'].map(
      (name): Row => [`\\${name}`, `大寫希臘字母 ${name}`],
    ),
  ],
  operator: [
    ['\\pm', '正負號'],
    ['\\mp', '負正號'],
    ['\\times', '乘號'],
    ['\\div', '除號'],
    ['\\cdot', '點乘'],
    ['\\ast', '星號'],
    ['\\circ', '合成、度'],
    ['\\oplus', '直和、互斥或'],
    ['\\otimes', '張量積'],
    ['\\cup', '聯集'],
    ['\\cap', '交集'],
    ['\\setminus', '差集'],
    ['\\land', '且'],
    ['\\lor', '或'],
    ['\\neg', '非'],
    ['\\forall', '對所有'],
    ['\\exists', '存在'],
    ['\\emptyset', '空集合'],
    ['\\infty', '無限大'],
    ['\\partial', '偏微分'],
    ['\\nabla', '梯度'],
    ['\\cdots', '置中刪節號'],
    ['\\ldots', '靠下刪節號'],
    ['\\vdots', '直向刪節號'],
    ['\\ddots', '斜向刪節號'],
    ['\\sin', '正弦'],
    ['\\cos', '餘弦'],
    ['\\tan', '正切'],
    ['\\log', '對數'],
    ['\\ln', '自然對數'],
    ['\\exp', '指數函數'],
    ['\\max', '最大值'],
    ['\\min', '最小值'],
  ],
  relation: [
    ['\\leq', '小於等於'],
    ['\\geq', '大於等於'],
    ['\\neq', '不等於'],
    ['\\approx', '約等於'],
    ['\\equiv', '恆等於、同餘'],
    ['\\sim', '相似、服從分布'],
    ['\\simeq', '近似相等'],
    ['\\cong', '全等、同構'],
    ['\\propto', '成正比'],
    ['\\ll', '遠小於'],
    ['\\gg', '遠大於'],
    ['\\in', '屬於'],
    ['\\notin', '不屬於'],
    ['\\ni', '包含元素'],
    ['\\subset', '子集'],
    ['\\supset', '超集'],
    ['\\subseteq', '子集或相等'],
    ['\\supseteq', '超集或相等'],
    ['\\perp', '垂直'],
    ['\\parallel', '平行'],
    ['\\mid', '整除、條件'],
    ['\\vdash', '推導出'],
    ['\\models', '語意蘊含'],
    ['\\frown', '下彎弧線'],
    ['\\smile', '上彎弧線'],
  ],
  arrow: [
    ['\\to', '趨近、映射到'],
    ['\\rightarrow', '向右箭頭'],
    ['\\leftarrow', '向左箭頭'],
    ['\\leftrightarrow', '左右箭頭'],
    ['\\Rightarrow', '向右雙線箭頭'],
    ['\\Leftarrow', '向左雙線箭頭'],
    ['\\Leftrightarrow', '左右雙線箭頭'],
    ['\\implies', '推得'],
    ['\\iff', '若且唯若'],
    ['\\uparrow', '向上箭頭'],
    ['\\downarrow', '向下箭頭'],
    ['\\updownarrow', '上下箭頭'],
    ['\\Uparrow', '向上雙線箭頭'],
    ['\\Downarrow', '向下雙線箭頭'],
    ['\\mapsto', '元素對應到'],
    ['\\longrightarrow', '長向右箭頭'],
    ['\\longleftarrow', '長向左箭頭'],
    ['\\hookrightarrow', '帶鉤向右箭頭'],
    ['\\rightleftharpoons', '可逆反應'],
    ['\\nearrow', '右上箭頭'],
    ['\\searrow', '右下箭頭'],
  ],
  font: [
    font('\\mathbb', '黑板粗體', 'R'),
    font('\\mathrm', '直立體', 'd'),
    font('\\mathbf', '粗體', 'v'),
    font('\\boldsymbol', '粗斜體', 'v'),
    font('\\mathit', '斜體', 'f'),
    font('\\mathcal', '書寫體', 'L'),
    font('\\mathscr', '花體', 'F'),
    font('\\mathfrak', '哥德體', 'g'),
    font('\\mathsf', '無襯線體', 'A'),
    font('\\mathtt', '等寬體', 'x'),
    font('\\text', '一般文字', 'abc'),
    font('\\operatorname', '函數名稱', 'rank'),
  ],
}

/** 自動完成與展開的符號共用的常用指令 */
export const LATEX_COMMANDS: readonly LatexCommand[] = LATEX_CATEGORIES.flatMap((category) =>
  ROWS[category].map(([name, description, template = name, preview = name]) => ({
    name,
    category,
    template: parseTemplate(template),
    description,
    preview,
  })),
)

/** 開頭符合的指令（區分大小寫），例如 `\fr`；完全相同的排最前面，其餘依清單順序 */
export function filterLatexCommands(prefix: string): LatexCommand[] {
  if (!/^\\[A-Za-z]/.test(prefix)) return []
  const matches = LATEX_COMMANDS.filter((command) => command.name.startsWith(prefix))
  return [...matches.filter((command) => command.name === prefix), ...matches.filter((command) => command.name !== prefix)]
}

/** 自動完成清單剛出現的內容：標示第一個，直接按「選取指令」就能選；沒有符合的指令時為 null */
export function latexCompletion(prefix: string): { commands: LatexCommand[]; selected: number } | null {
  const commands = filterLatexCommands(prefix)
  return commands.length > 0 ? { commands, selected: 0 } : null
}
