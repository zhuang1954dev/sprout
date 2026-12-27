import { describe, expect, it } from 'vitest'

/** src/ 全部程式的原始碼，key 為 `/src/...` */
const sources = import.meta.glob<string>('/src/**/*.{ts,tsx}', { query: '?raw', import: 'default', eager: true })

/** import／export … from '…'、import '…'、import('…')、vi.mock('…') 等的路徑 */
const SPECIFIER = /\bfrom\s*(['"`])([^'"`\n]+)\1|\bimport\s*(?:<[^>]*>\s*)?\(?\s*(['"`])([^'"`\n]+)\3|\bvi\.\w+\(\s*(['"`])([^'"`\n]+)\5/g

const MODULE_PATH = /^\/src\/modules\/([^/]+)(?:\/(.*))?$/

/** 相對路徑換算成 `/src/...`；第三方套件為 null */
function resolve(file: string, specifier: string): string | null {
  if (!/^\.{0,2}\/|^\.{1,2}$/.test(specifier)) return null
  return new URL(specifier, `file://${file}`).pathname.replace(/\/$/, '')
}

/** 所在的模組名稱；不在模組目錄內（含 src/modules/ 下的檔案）時為 null */
function moduleOf(file: string): string | null {
  const match = MODULE_PATH.exec(file)
  return match?.[2] ? match[1] : null
}

/** 違反 module-workflow.md §3、§4 的 import，每筆為「檔案 → import 路徑」 */
function violations(files: Record<string, string>): string[] {
  return Object.entries(files).flatMap(([file, source]) => {
    const own = moduleOf(file)
    return [...source.matchAll(SPECIFIER)].flatMap((match) => {
      const specifier = match[2] ?? match[4] ?? match[6]
      const target = resolve(file, specifier)
      if (target === null) return []
      const [, name, inner] = MODULE_PATH.exec(target) ?? []
      const allowed = name ? name === own || !inner || /^index(\.ts)?$/.test(inner) : own === null
      return allowed ? [] : [`${file} → ${specifier}`]
    })
  })
}

/** 單一檔案只有一個 import 時的檢查結果 */
const check = (file: string, specifier: string) => violations({ [file]: `import { x } from '${specifier}'` })

describe('模組 import 邊界', () => {
  it('src/ 全部程式都符合', () => {
    expect(Object.keys(sources)).toContain('/src/modules/markdown/index.ts')
    expect(violations(sources)).toEqual([])
  })

  it('模組外只能引用模組入口', () => {
    const file = '/src/components/MarkdownPanel.tsx'
    expect(check(file, '../modules/markdown')).toEqual([])
    expect(check(file, '../modules/markdown/index')).toEqual([])
    expect(check(file, '../core/model')).toEqual([])
    expect(check(file, '../modules/markdown/parse.ts')).toEqual([`${file} → ../modules/markdown/parse.ts`])
  })

  it.each(['core', 'store', 'components', 'storage', 'export', 'sync'])('模組內不可引用 src/%s/', (layer) => {
    const file = '/src/modules/markdown/parse.ts'
    expect(check(file, `../../${layer}/x`)).toEqual([`${file} → ../../${layer}/x`])
  })

  it('模組內可引用同模組檔案、其他模組入口與第三方套件', () => {
    const file = '/src/modules/markdown/parse.ts'
    expect(check(file, './types')).toEqual([])
    expect(check(file, '../other')).toEqual([])
    expect(check(file, 'katex')).toEqual([])
    expect(check(file, '../other/parse')).toEqual([`${file} → ../other/parse`])
  })

  it('涵蓋多行、型別、重新匯出、副作用與動態 import', () => {
    const file = '/src/App.tsx'
    const path = './modules/markdown/parse'
    const forms = [
      `import {\n  a,\n  b,\n} from '${path}'`,
      `import type { A } from "${path}"`,
      `export * from '${path}'`,
      `import '${path}'`,
      `const a = await import('${path}')`,
      `vi.mock('${path}')`,
    ]
    for (const source of forms) expect(violations({ [file]: source })).toEqual([`${file} → ${path}`])
  })
})
