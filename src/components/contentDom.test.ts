import { describe, expect, it, vi } from 'vitest'

vi.mock('katex/dist/katex.min.css', () => ({}))

const { contentToHtml } = await import('./contentDom')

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
