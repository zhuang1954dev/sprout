import { describe, expect, it } from 'vitest'
import type { ClipNode } from '../core/clipboardTree'
import { extractTree } from '../core/clipboardTree'
import type { Canvas, Segment } from '../core/model'
import { setNote } from '../core/note'
import { addChild, createCanvas, updateContent } from '../core/operations'
import { hasMarkdownHeading, parseMarkdownDoc, toMarkdownDoc, treeToMarkdown } from './markdownDoc'

const text = (value: string): Segment => ({ type: 'text', text: value })

/** 依路徑建立檔案：[[content, children]] */
type Spec = [Segment[], Spec[]]

function build(spec: Spec): Canvas {
  let file = createCanvas('畫布 1', 'x', 100)
  file = updateContent(file, file.rootId, spec[0], 100)
  const add = (parentId: string, children: Spec[]) => {
    for (const [content, grand] of children) {
      const result = addChild(file, parentId, 100)
      file = updateContent(result.canvas, result.nodeId!, content, 100)
      add(result.nodeId!, grand)
    }
  }
  add(file.rootId, spec[1])
  return file
}

/** 第 depth 層的單線分支 */
function chain(depth: number): Spec {
  let spec: Spec = [[text(`L${depth}`)], []]
  for (let d = depth - 1; d >= 0; d--) spec = [[text(`L${d}`)], [spec]]
  return spec
}

const image = (assetId: string, width = 40, height = 20): Segment => ({ type: 'image', assetId, width, height })

/** 根 → a → b，b 的子節點又指回 a（不合法的循環資料） */
function cyclic(): Canvas {
  let canvas: Canvas = createCanvas('畫布 1', '主題', 0)
  const a = addChild(canvas, canvas.rootId, 0)
  const b = addChild(a.canvas, a.nodeId!, 0)
  canvas = b.canvas
  const bNode = canvas.nodes[b.nodeId!]
  return { ...canvas, nodes: { ...canvas.nodes, [bNode.id]: { ...bNode, children: [a.nodeId!] } } }
}

describe('toMarkdownDoc', () => {
  it('表格語法照原樣匯出，套用回來內容不變（含從第一行開始的表格與備註中的表格）', () => {
    const table = '| 項目 | 數量 |\n|:---|---:|\n| a \\| b | 3 |'
    const base = build([[text('根')], [[[text(table)], []], [[text(`清單\n${table}\n後面`)], []]]])
    const childId = base.nodes[base.rootId].children[0]
    const canvas = setNote(base, { kind: 'node', id: childId }, [text(table)], 100)
    const doc = toMarkdownDoc(canvas)
    expect(doc.text).toContain('## | 項目 | 數量 |')
    const parsed = parseMarkdownDoc(doc.text, doc.images)!
    expect(parsed.children.map((child) => child.content)).toEqual([[text(table)], [text(`清單\n${table}\n後面`)]])
    expect(parsed.children[0].note).toEqual([text(table)])
  })

  it('標題層級、段落、公式、錢號、圖片路徑', () => {
    const file = build([
      [text('物理')],
      [
        [
          [text('力學')],
          [
            [
              [
                text('牛頓第二定律 '),
                { type: 'formula', latex: 'F = ma' },
                text('\n質量固定時 $5\n- 不是清單\n# 不是標題\n1. 不是編號'),
                image('a'),
              ],
              [],
            ],
          ],
        ],
        [[text('電磁學'), image('a'), image('b', 80, 40)], []],
      ],
    ])
    const doc = toMarkdownDoc(file, { extensionOf: (id) => (id === 'b' ? 'jpg' : 'png') })
    expect(doc.text).toBe(
      [
        '# 物理',
        '',
        '## 力學',
        '',
        '### 牛頓第二定律 $F = ma$',
        '質量固定時 \\$5',
        '\\- 不是清單',
        '\\# 不是標題',
        '1\\. 不是編號![圖片 40x20](images/1.png)',
        '',
        '## 電磁學![圖片 40x20](images/1.png)![圖片 80x40](images/2.jpg)',
        '',
      ].join('\n'),
    )
    expect(doc.images).toEqual([
      { path: 'images/1.png', assetId: 'a', width: 40, height: 20 },
      { path: 'images/2.jpg', assetId: 'b', width: 80, height: 40 },
    ])
  })

  it('第 6 層以下改為縮排清單，清單之間不空行', () => {
    const file = build(chain(7))
    expect(toMarkdownDoc(file).text).toBe(
      '# L0\n\n## L1\n\n### L2\n\n#### L3\n\n##### L4\n\n###### L5\n\n- L6\n  - L7\n',
    )
  })
})

describe('parseMarkdownDoc', () => {
  const roundTrip = (file: Canvas) => {
    const doc = toMarkdownDoc(file)
    const tree = parseMarkdownDoc(doc.text, doc.images)
    const strip = (node: ReturnType<typeof extractTree>): unknown =>
      node && { content: node.content, children: node.children.map(strip) }
    expect(strip(tree)).toEqual(strip(extractTree(file, file.rootId)))
  }

  it('匯出再解析，節點樹與內容一致', () => {
    roundTrip(
      build([
        [text('物理 '), { type: 'formula', latex: 'x^2' }],
        [
          [[text('甲\n第二行 $5\n- 清單字\n# 井號\n3. 數字\n``` 不是`程式碼'), image('a')], [[[text('乙')], []]]],
          [[image('a'), text('丙')], []],
        ],
      ]),
    )
    roundTrip(build(chain(8)))
    roundTrip(
      build([
        [text('**粗** *斜* ~~刪~~ `碼` [連](https://a.tw)')],
        [[[text('*斜開頭*\n**粗開頭**\n\\*星號')], []]],
      ]),
    )
  })

  it('外部 Markdown：\\$ 換成 $ 再還原公式（AI 對話複製的內容）', () => {
    const tree = parseMarkdownDoc('# 儲蓄 \\$S\\$\n公式：\n\\$\\$ S=Y-C \\$\\$\n## 價格 \\$5 到 \\$10', [])
    expect(tree?.content).toEqual([text('儲蓄 '), { type: 'formula', latex: 'S' }, text('\n公式：\n'), { type: 'formula', latex: ' S=Y-C ', display: true }])
    expect(tree?.children[0].content).toEqual([text('價格 $5 到 $10')])
  })

  it('外部 Markdown：未配對的 \\$ 不配成公式，公式內 \\<、\\\\% 還原（#518）', () => {
    const tree = parseMarkdownDoc(String.raw`# 跳脫成 \$（例如 \$Y\<C\$、\$\$ 20\\% \$\$`, [])
    expect(tree?.content).toEqual([
      text('跳脫成 $（例如 '),
      { type: 'formula', latex: 'Y<C' },
      text('、'),
      { type: 'formula', latex: ' 20\\% ', display: true },
    ])
  })

  it('匯出再套用：文字中的錢號不變（#518）', () => {
    const tree = parseMarkdownDoc(String.raw`# 價格 \$5 和 \$6`, [])
    expect(tree?.content).toEqual([text('價格 $5 和 $6')])
  })

  it('外部 Markdown：跳級標題、清單縮排、第一行不是標題', () => {
    const tree = parseMarkdownDoc(
      ['前言', '說明', '', '### 跳級', '* 項目', '    * 子項', '  接續', '- 項目二', '## 同層'].join('\n'),
      [],
    )
    const show = (node: NonNullable<typeof tree>): unknown => [
      node.content.map((s) => (s.type === 'text' ? s.text : s.type)).join(''),
      node.children.map(show),
    ]
    expect(show(tree!)).toEqual([
      '前言\n說明',
      [
        ['跳級', [['項目', [['子項\n接續', []]]], ['項目二', []]]],
        ['同層', []],
      ],
    ])
  })

  it('圖片：已知路徑還原（替代文字可改大小），未知路徑保留為文字', () => {
    const tree = parseMarkdownDoc('# 根 ![圖片 100x50](images/1.png) ![x](other.png)', [
      { path: 'images/1.png', assetId: 'a', width: 40, height: 20 },
    ])
    expect(tree!.content).toEqual([text('根 '), image('a', 100, 50), text(' ![x](other.png)')])
  })

  it('程式碼區塊內的每一行都是文字，不當成標題或清單', () => {
    const tree = parseMarkdownDoc(['# 根', '```', '# 註解', '- 項目', '~~~', '```', '## 子'].join('\n'), [])
    expect(tree!.content).toEqual([text('根\n```\n# 註解\n- 項目\n~~~\n```')])
    expect(tree!.children.map((child) => child.content)).toEqual([[text('子')]])
  })

  it('沒有內容時回傳 null', () => {
    expect(parseMarkdownDoc('\n  \n', [])).toBeNull()
  })
})

describe('parseMarkdownDoc 長空白行效能（#33）', () => {
  const spaces = ' '.repeat(100_000)
  it.each([
    ['標題', `# x${spaces}y`],
    ['清單項目', `# 根\n- x${spaces}y`],
  ])('%s中間夾大量空白時在線性時間內完成', (_, input) => {
    const start = performance.now()
    parseMarkdownDoc(input, [])
    expect(performance.now() - start).toBeLessThan(1000)
  }, 60_000)
})

describe('深層節點（#140）', () => {
  it('5000 層單線節點鏈也能轉成 Markdown', () => {
    const canvas = createCanvas('畫布 1', 'n0', 0)
    let parent = canvas.nodes[canvas.rootId]
    for (let i = 1; i < 5000; i++) {
      const child = { ...parent, id: `n${i}`, parentId: parent.id, children: [], content: [text(`n${i}`)] }
      parent.children = [child.id]
      canvas.nodes[child.id] = child
      parent = child
    }
    const lines = toMarkdownDoc(canvas).text.split('\n').filter((line) => line !== '')
    expect(lines).toHaveLength(5000)
    expect(lines[4999]).toBe(`${'  '.repeat(4999 - 6)}- n4999`)
  })

  it('6000 層的 Markdown 也能轉回節點樹', () => {
    const lines = Array.from({ length: 6000 }, (_, i) => (i < 6 ? `${'#'.repeat(i + 1)} n${i}` : `${' '.repeat(i - 6)}- n${i}`))
    let tree = parseMarkdownDoc(lines.join('\n'), [])!
    let depth = 1
    while (tree.children.length > 0) {
      tree = tree.children[0]
      depth++
    }
    expect(depth).toBe(6000)
    expect(tree.content).toEqual([text('n5999')])
  })
})

describe('循環資料（#140）', () => {
  it('轉成 Markdown 時每個節點只走一次', () => {
    expect(toMarkdownDoc(cyclic()).text.match(/^#+/gm)).toHaveLength(3)
  })
})

describe('Markdown 備註', () => {
  it('備註寫成節點下方 > 開頭的行，保留行首縮排與空行，圖片列入清單', () => {
    let canvas = build([[text('根')], [[[text('甲\n第二行')], []]]])
    const a = canvas.nodes[canvas.rootId].children[0]
    canvas = setNote(canvas, { kind: 'node', id: a }, [text('備註一\n  縮排\n\n'), image('n'), text(' 與 '), { type: 'formula', latex: 'x' }], 100)
    const doc = toMarkdownDoc(canvas)
    expect(doc.text).toBe('# 根\n\n## 甲\n第二行\n> 備註一\n>   縮排\n>\n> ![圖片 40x20](images/1.png) 與 $x$\n')
    expect(doc.images.map((item) => item.assetId)).toEqual(['n'])
  })

  it('往返：備註還原到原節點，第 6 層以下的清單節點也可以', () => {
    let canvas = build(chain(7))
    const deep = Object.values(canvas.nodes).find((node) => node.content[0]?.type === 'text' && node.content[0].text === 'L7')!
    canvas = setNote(canvas, { kind: 'node', id: deep.id }, [text('深層備註\n  第二行')], 100)
    canvas = setNote(canvas, { kind: 'node', id: canvas.rootId }, [text('根備註'), image('n')], 100)
    const doc = toMarkdownDoc(canvas)
    const tree = parseMarkdownDoc(doc.text, doc.images)!
    expect(tree).toEqual(stripRefs(extractTree(canvas, canvas.rootId)!))
  })

  it('段落開頭的 \\> 保留在內容（顯示為 >），程式碼區塊內的 > 不是備註', () => {
    const tree = parseMarkdownDoc('# 根\n\\> 引用\n```\n> 程式\n```\n> 備註', [])!
    expect(tree.content).toEqual([text('根\n\\> 引用\n```\n> 程式\n```')])
    expect(tree.note).toEqual([text('備註')])
  })
})

/** 去掉 ref、style，只比對內容、備註與結構 */
function stripRefs(tree: ReturnType<typeof extractTree> & object): unknown {
  const { ref: _ref, ...rest } = tree
  return { ...rest, style: {}, children: tree.children.map(stripRefs) }
}

describe('分支轉 Markdown（複製到其他 App）', () => {
  it('只含複製的分支，分支頂端為 #，含備註', () => {
    let canvas = build([[text('根')], [[[text('甲')], [[[text('甲一')], []]]], [[text('乙')], []]]])
    const a = canvas.nodes[canvas.rootId].children[0]
    canvas = setNote(canvas, { kind: 'node', id: a }, [text('備註')], 100)
    expect(treeToMarkdown(extractTree(canvas, a)!).text).toBe('# 甲\n> 備註\n\n## 甲一\n')
  })

  it('10000 層的分支也能轉成 Markdown（#140）', () => {
    let tree: ClipNode = { content: [text('9999')], style: {}, collapsed: false, children: [] }
    for (let i = 9998; i >= 0; i--) tree = { content: [text(`${i}`)], style: {}, collapsed: false, children: [tree] }
    const lines = treeToMarkdown(tree).text.trimEnd().split('\n')
    expect(lines[lines.length - 1]).toBe(`${'  '.repeat(9999 - 6)}- 9999`)
  })

  it('hasMarkdownHeading：程式碼區塊外有 # 標題行才算', () => {
    expect(hasMarkdownHeading('前言\n## 標題')).toBe(true)
    expect(hasMarkdownHeading('#')).toBe(true)
    expect(hasMarkdownHeading('甲\n\t乙\n#標籤')).toBe(false)
    expect(hasMarkdownHeading('```\n# 註解\n```\n內容')).toBe(false)
  })
})

describe('Markdown 標籤', () => {
  const tags = {
    t1: { id: 't1', name: '待辦', color: '#e53e3e', updatedAt: 100 },
    t2: { id: 't2', name: '前端', color: '#3182ce', updatedAt: 100 },
  }

  it('標籤以 #名稱 寫在第一行最後，套用時還原', () => {
    const canvas = build([[text('根')], [[[text('登入\n說明')], []]]])
    const child = canvas.nodes[canvas.rootId].children[0]
    const tagged: Canvas = { ...canvas, nodes: { ...canvas.nodes, [child]: { ...canvas.nodes[child], tags: ['t1', 't2'] } } }
    const doc = toMarkdownDoc(tagged, { tags })
    expect(doc.text).toBe('# 根\n\n## 登入 #待辦 #前端\n說明\n')
    const tree = parseMarkdownDoc(doc.text, [])!
    expect(tree.tags).toBeUndefined()
    expect(tree.children[0].tags).toEqual([{ name: '待辦' }, { name: '前端' }])
    expect(tree.children[0].content).toEqual([text('登入\n說明')])
  })

  it('節點文字中沒有空格的 > 往返不變；Markdown 中的 >乙 仍是備註（#512）', () => {
    for (const body of ['甲\n>乙', '甲\n>', '甲\n>> 乙', '甲\n\\> 乙']) {
      const doc = toMarkdownDoc(build([[text(body)], []]))
      expect(parseMarkdownDoc(doc.text, doc.images)).toMatchObject({ content: [text(body)] })
    }
    expect(parseMarkdownDoc('# 甲\n\n>乙', [])).toMatchObject({ content: [text('甲')], note: [text('乙')] })
  })

  it('第一行最後本來就以 # 開頭時加上跳脫，往返不變成標籤', () => {
    const canvas = build([[text('根 #1')], [[[text('#甲')], []], [[text('a \\#b')], []]]])
    const doc = toMarkdownDoc(canvas)
    expect(doc.text).toBe('# 根 \\#1\n\n## \\#甲\n\n## a \\\\#b\n')
    const tree = parseMarkdownDoc(doc.text, [])!
    expect(tree.content).toEqual([text('根 #1')])
    expect(tree.children.map((c) => [c.content, c.tags])).toEqual([
      [[text('#甲')], undefined],
      [[text('a \\#b')], undefined],
    ])
  })

  it('清單項目的標籤也還原；名稱不合法的 # 文字保留為內容', () => {
    const tree = parseMarkdownDoc('# 根\n## a\n### b\n#### c\n##### d\n###### e\n- 深 #甲\n- 只有井號 #', [])!
    let deep = tree
    while (deep.children.length > 0) deep = deep.children[0]
    expect(deep.tags).toEqual([{ name: '甲' }])
    expect(deep.content).toEqual([text('深')])
  })
})

describe('Markdown 區塊公式', () => {
  const display = (latex: string): Segment => ({ type: 'formula', latex, display: true })
  const inline = (latex: string): Segment => ({ type: 'formula', latex })

  it('段落中的區塊公式寫成 $$...$$ 並保留換行；行內公式仍是 $...$', () => {
    const file = build([[text('根')], [[[text('說明\n'), display('\nA = 1 \\\\\nC = 2\n'), text('\n行內 '), inline('x')], []]]])
    expect(toMarkdownDoc(file).text).toBe('# 根\n\n## 說明\n$$\nA = 1 \\\\\nC = 2\n$$\n行內 $x$\n')
  })

  it('第一行的區塊公式把換行合併成空白，寫成單行標題，套用回來仍是區塊公式', () => {
    const file = build([[display('\nA = 1 \\\\\nC = 2\n'), text('\n下一行')], []])
    const { text: md } = toMarkdownDoc(file)
    expect(md).toBe('# $$ A = 1 \\\\ C = 2 $$\n下一行\n')
    expect(parseMarkdownDoc(md, [])!.content).toEqual([display(' A = 1 \\\\ C = 2 '), text('\n下一行')])
  })

  it('往返：段落與備註中的多行區塊公式還原', () => {
    let file = build([[text('根')], [[[text('甲\n'), display('\nx\n')], []]]])
    const child = file.nodes[file.rootId].children[0]
    file = setNote(file, { kind: 'node', id: child }, [text('備註\n'), display('\ny\n')], 100)
    const tree = parseMarkdownDoc(toMarkdownDoc(file).text, [])!
    expect(tree.children[0].content).toEqual([text('甲\n'), display('\nx\n')])
    expect(tree.children[0].note).toEqual([text('備註\n'), display('\ny\n')])
  })

  it('外部 Markdown：$$ 之間有空行時不是公式', () => {
    const tree = parseMarkdownDoc('# 根\n$$\na\n\nb\n$$\n', [])!
    expect(tree.content.some((segment) => segment.type === 'formula')).toBe(false)
  })
})

describe('Markdown 程式碼區塊', () => {
  const words = (content: Segment[]) => content.map((s) => (s.type === 'text' ? s.text : s.type)).join('')

  it('程式碼區塊原樣寫出：保留縮排與空行，區塊內的 #、>、- 不加跳脫', () => {
    const doc = toMarkdownDoc(build([[text('標題\n```js\n# 註解\n> 引用\n\n  - 項目\n```\n後')], []])).text
    expect(doc).toBe('# 標題\n```js\n# 註解\n> 引用\n\n  - 項目\n```\n後\n')
    expect(words(parseMarkdownDoc(doc, [])!.content)).toBe('標題\n```js\n# 註解\n> 引用\n\n  - 項目\n```\n後')
  })

  it('第一行就是程式碼區塊時標題為空，套用回來後第一行仍是程式碼區塊', () => {
    const doc = toMarkdownDoc(build([[text('```\nlet a = 1\n```')], [[[text('子')], []]]])).text
    expect(doc).toBe('#\n```\nlet a = 1\n```\n\n## 子\n')
    const tree = parseMarkdownDoc(doc, [])!
    expect(words(tree.content)).toBe('```\nlet a = 1\n```')
    expect(tree.children.map((child) => words(child.content))).toEqual(['子'])
  })

  it('沒有結尾記號的程式碼區塊寫出時補上結尾，不延續到下一個節點', () => {
    const doc = toMarkdownDoc(build([[text('甲\n~~~~\nx')], [[[text('乙')], []]]])).text
    expect(doc).toBe('# 甲\n~~~~\nx\n~~~~\n\n## 乙\n')
    expect(parseMarkdownDoc(doc, [])!.children).toHaveLength(1)
  })

  it('程式碼區塊中的錢號原樣寫出，重複套用內容不變；區塊外的錢號仍寫成 \\$（#492）', () => {
    const content = [text('價格 $5\n```\necho $HOME\n```')]
    const first = toMarkdownDoc(build([content, []]))
    expect(first.text).toBe('# 價格 \\$5\n```\necho $HOME\n```\n')
    const applied = parseMarkdownDoc(first.text, first.images)!.content
    expect(applied).toEqual(content)
    expect(toMarkdownDoc(build([applied, []])).text).toBe(first.text)
  })

  it('清單項目中的程式碼區塊去掉清單縮排', () => {
    const tree = parseMarkdownDoc(['# 根', '- 項目', '  ```', '    縮排', '  ```'].join('\n'), [])!
    expect(words(tree.children[0].content)).toBe('項目\n```\n  縮排\n```')
  })

  it('程式碼區塊中的圖片與公式文字：圖片還原，公式保留為文字', () => {
    const images = [{ path: 'images/1.png', assetId: 'a', width: 40, height: 20 }]
    const tree = parseMarkdownDoc('# 根\n```\n![圖片 40x20](images/1.png)$x$\n```\n$y$', images)!
    expect(tree.content).toEqual([text('根\n```\n'), image('a'), text('$x$\n```\n'), { type: 'formula', latex: 'y' }])
  })
})

describe('外部 Markdown 的其他寫法', () => {
  it('有序清單併入目前節點，其下的 - 項目成為子節點', () => {
    const tree = parseMarkdownDoc('# 根\n3. 甲\n   - 乙\n4. 丙', [])!
    expect(tree.content).toEqual([text('根\n3. 甲')])
    expect(tree.children.map((child) => child.content)).toEqual([[text('乙\n4. 丙')]])
  })

  it('清單縮排不受中間沒有縮排的段落影響', () => {
    const tree = parseMarkdownDoc('# 根\n- 甲\n\n段落\n  - 乙', [])!
    expect(tree.children[0].content).toEqual([text('甲\n段落')])
    expect(tree.children[0].children.map((child) => child.content)).toEqual([[text('乙')]])
  })

  it('以引用或清單開頭：第一行是根節點的文字', () => {
    const quoted = parseMarkdownDoc('> 甲\n> 乙', [])!
    expect([quoted.content, quoted.note]).toEqual([[text('> 甲')], [text('乙')]])
    const listed = parseMarkdownDoc('- 甲\n- 乙', [])!
    expect([listed.content, listed.children.map((child) => child.content)]).toEqual([[text('- 甲')], [[text('乙')]]])
  })

  it('公式不跨過圖片', () => {
    const images = [{ path: 'images/1.png', assetId: 'a', width: 40, height: 20 }]
    expect(parseMarkdownDoc('# \\$a![圖片 40x20](images/1.png)b\\$', images)!.content).toEqual([text('$a'), image('a'), text('b$')])
  })
})

describe('節點內容中的空行（#676）', () => {
  const keep = { keepBlankLines: true }
  const contents = (markdown: string) => {
    const tree = parseMarkdownDoc(markdown, [], keep)!
    return [tree.content, ...tree.children.map((child) => child.content)]
  }
  const roundTrip = (content: string) => {
    const doc = toMarkdownDoc(build([[text('根')], [[[text(content)], [[[text('子')], []]]], [[text('後')], []]]]))
    const tree = parseMarkdownDoc(doc.text, doc.images, keep)!
    expect(tree.children).toHaveLength(2)
    expect(tree.children[0].children).toHaveLength(1)
    return tree.children[0].content
  }

  it('照樣寫出空行，修改其他行後空行仍在', () => {
    const doc = toMarkdownDoc(build([[text('根')], [[[text('前端\n第一段\n\n第二段')], []]]]))
    expect(doc.text).toBe('# 根\n\n## 前端\n第一段\n\n第二段\n')
    expect(contents(doc.text.replace('第一段', '第一段A'))[1]).toEqual([text('前端\n第一段A\n\n第二段')])
  })

  it.each([
    '前端\n\n下段',
    '甲\n\n\n\n乙\n\n丙',
    '甲\n\n```\na\n\n\nb\n\n```\n\n乙',
    '甲\n```\na\n```\n\n```\nb\n```',
    '甲\n1. 一\n\n2. 二',
    '甲\n\n- 項目\n\n# 井字',
  ])('轉成 Markdown 再轉回來內容不變：%j', (content) => {
    expect(roundTrip(content)).toEqual([text(content)])
  })

  it('第 6 層以下的清單項目也保留', () => {
    const spec = chain(7)
    let level = spec
    while (level[1].length > 0) level = level[1][0]
    level[0] = [text('底\n一\n\n二\n```\na\n\nb\n```\n\n三')]
    const doc = toMarkdownDoc(build(spec))
    expect(doc.text).toContain('  - 底\n    一\n\n    二\n')
    let node = parseMarkdownDoc(doc.text, [], keep)!
    while (node.children.length > 0) node = node.children[0]
    expect(node.content).toEqual(level[0])
  })

  it('節點之間、內容最後與備註前後的空行不算內容', () => {
    expect(contents('\n\n# 根\n\n\n## 甲\n\n\n## 乙\n\n')).toEqual([[text('根')], [text('甲')], [text('乙')]])
    const noted = parseMarkdownDoc('# 根\n一\n\n> 備\n>\n> 註\n\n二\n\n三', [], keep)!
    expect([noted.content, noted.note]).toEqual([[text('根\n一\n二\n\n三')], [text('備\n\n註')]])
    const listed = parseMarkdownDoc('# 根\n\n- 甲\n\n- 乙\n\n  - 丙\n\n    段落\n\n- 丁', [], keep)!
    expect(listed.children.map((child) => child.content)).toEqual([[text('甲')], [text('乙')], [text('丁')]])
    expect(listed.children[1].children[0].content).toEqual([text('丙\n\n段落')])
    const afterNote = parseMarkdownDoc('# 根\n- 甲\n  > 備註\n- 乙\n\n  段落', [], keep)!
    expect(afterNote.children[1].content).toEqual([text('乙\n\n段落')])
    const canvas = build([[text('根\n一\n\n')], [[[text('甲')], []]]])
    expect(toMarkdownDoc(canvas).text).toBe('# 根\n一\n\n## 甲\n')
  })

  it('空標題、空一行再接程式碼區塊：第一行就是程式碼區塊', () => {
    expect(contents('#\n\n```\na\n```')).toEqual([[text('```\na\n```')]])
  })

  it('公式不跨過空行', () => {
    expect(contents('# 根\n$$\na\n\nb\n$$\n')).toEqual([[text('根\n$$\na\n\nb\n$$')]])
    expect(contents('# 根\n\\$\\$\na\n\nb\n\\$\\$\n')).toEqual([[text('根\n$$\na\n\nb\n$$')]])
  })

  it('沒有啟用時略過空行，與原本相同', () => {
    expect(parseMarkdownDoc('# 根\n\n一\n\n\n二\n\n```\na\n\nb\n```\n\n三', [])!.content).toEqual([text('根\n一\n二\n```\na\n\nb\n```\n三')])
  })
})
