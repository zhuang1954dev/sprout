import { describe, expect, it } from 'vitest'
import type { ClipNode } from '../core/clipboardTree'
import { treeToMarkdown } from '../export/markdownDoc'
import { localizePayloadContent, localizeTrees, plainTextTrees, textSegments } from './clipboardContent'

const io = { load: async () => undefined, save: async () => 'x' }

/** 10000 層單線分支（#140） */
function chainTree(): ClipNode {
  let tree: ClipNode = { content: [{ type: 'text', text: '9999' }], style: {}, collapsed: false, children: [] }
  for (let i = 9998; i >= 0; i--) tree = { content: [{ type: 'text', text: `${i}` }], style: {}, collapsed: false, children: [tree] }
  return tree
}

describe('深層分支（#140）', () => {
  it('10000 層的分支也能貼上為節點', async () => {
    let [tree] = await localizeTrees({ kind: 'nodes', fileId: 'f', trees: [chainTree()] }, 'f', io)
    let depth = 1
    while (tree.children.length > 0) {
      tree = tree.children[0]
      depth++
    }
    expect(depth).toBe(10000)
    expect(tree.content).toEqual([{ type: 'text', text: '9999' }])
  })

  it('10000 層的分支也能貼到編輯器，每個節點一行', async () => {
    const content = await localizePayloadContent({ kind: 'nodes', fileId: 'f', trees: [chainTree()] }, 'f', io)
    const lines = content.map((segment) => (segment.type === 'text' ? segment.text : '')).join('').split('\n')
    expect(lines).toHaveLength(10000)
    expect(lines[9999]).toBe('9999')
  })
})

describe('貼上外部多行文字', () => {
  const leaf = (label: string, children: ClipNode[] = []): ClipNode => ({
    content: [{ type: 'text', text: label }],
    style: {},
    collapsed: false,
    children,
  })

  it('有 # 標題行：照 Markdown 套用規則，> 行成為備註', () => {
    expect(plainTextTrees('', '# 甲\n第二行\n> 備註\n\n## 甲一\n- 清單')).toEqual([
      {
        ...leaf('甲\n第二行', [leaf('甲一', [leaf('清單')])]),
        note: [{ type: 'text', text: '備註' }],
      },
    ])
  })

  it('有 # 標題行：段落之間的空行略過', () => {
    expect(plainTextTrees('', '# 甲\n\n一\n\n二')).toEqual([leaf('甲\n一\n二')])
  })

  it('沒有 # 標題行：每行一個節點，依縮排成為子節點', () => {
    expect(plainTextTrees('', '甲\n\t乙\n丙')).toEqual([leaf('甲', [leaf('乙')]), leaf('丙')])
  })

  it('\\$ 換成 $ 再辨識公式：編輯中貼上與選取時貼上', () => {
    expect(textSegments('', '\\$S=Y-C\\$')).toEqual([{ type: 'formula', latex: 'S=Y-C' }])
    expect(textSegments('', '\\$\\$ S=Y-C \\$\\$')).toEqual([{ type: 'formula', latex: ' S=Y-C ', display: true }])
    expect(plainTextTrees('', '# 甲 \\$x\\$\n## 乙')).toEqual([
      { ...leaf('甲 ', [leaf('乙')]), content: [{ type: 'text', text: '甲 ' }, { type: 'formula', latex: 'x' }] },
    ])
  })

  it('未配對的 \\$ 不配成公式，公式內 \\<、\\\\% 還原：編輯中貼上（#518）', () => {
    expect(textSegments('', String.raw`跳脫成 \$（例如 \$Y\<C\$、\$\$ 20\\% \$\$`)).toEqual([
      { type: 'text', text: '跳脫成 $（例如 ' },
      { type: 'formula', latex: 'Y<C' },
      { type: 'text', text: '、' },
      { type: 'formula', latex: ' 20\\% ', display: true },
    ])
  })

  it('從 Sprout 複製的 Markdown 文字貼回，節點與備註還原', () => {
    const tree: ClipNode = {
      ...leaf('甲', [{ ...leaf('乙\n說明'), note: [{ type: 'text', text: '備註一\n  縮排' }] }, leaf('丙')]),
      note: [{ type: 'formula', latex: 'x^2' }],
    }
    expect(plainTextTrees('', treeToMarkdown(tree).text)).toEqual([tree])
  })
})
