import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('katex/dist/katex.min.css', () => ({}))

const { contentFromDom, contentToHtml } = await import('./contentDom')

describe('contentToHtml', () => {
  it('圖片寬高不是數字時不產生 HTML 標籤 (#35)', () => {
    const html = contentToHtml([
      { type: 'image', assetId: 'a', width: '1"><img src=x onerror=alert(1)>' as never, height: 20 },
    ])
    expect(html).not.toContain('<img')
  })

  it('formatted 時表格語法轉為表格，編輯器（未 formatted）維持原始文字', () => {
    const content = [{ type: 'text' as const, text: '| <b> | 乙 |\n|---|---|\n| 1 | |' }]
    const html = contentToHtml(content, { formatted: true })
    expect(html.match(/<th /g)).toHaveLength(2)
    expect(html.match(/<td /g)).toHaveLength(2)
    expect(html).toContain('&lt;b&gt;')
    expect(contentToHtml(content)).toBe('| &lt;b&gt; | 乙 |\n|---|---|\n| 1 | |')
  })
})

describe('contentFromDom', () => {
  class FakeNode {
    static TEXT_NODE = 3
    nodeType = 1
    tagName = 'SPAN'
    dataset = {}
    textContent = ''
    childNodes: FakeNode[]
    constructor(childNodes: FakeNode[] = []) {
      this.childNodes = childNodes
    }
    get lastChild() {
      return this.childNodes[this.childNodes.length - 1] ?? null
    }
  }
  const text = (value: string) => Object.assign(new FakeNode(), { nodeType: 3, textContent: value })
  const read = (...nodes: FakeNode[]) => {
    vi.stubGlobal('Node', FakeNode)
    vi.stubGlobal('HTMLElement', FakeNode)
    return contentFromDom(new FakeNode(nodes) as unknown as Node, { editor: true })
  }
  afterEach(() => vi.unstubAllGlobals())

  it('備註行按 Enter 後，結尾有空的文字節點時仍略過瀏覽器補的換行', () => {
    expect(read(text(''), new FakeNode([text('>'), text('\n> '), text('\n')]), text(''))).toEqual([{ type: 'text', text: '>\n> ' }])
  })

  it('結尾只略過一個換行，使用者輸入的空行保留', () => {
    expect(read(new FakeNode([text('>')]), text('\n\n'), text(''))).toEqual([{ type: 'text', text: '>\n' }])
  })
})
