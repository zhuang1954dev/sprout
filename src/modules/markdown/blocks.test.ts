import { describe, expect, it } from 'vitest'
import { parseMarkdown, splitCodeBlocks, stringifyMarkdown } from './index'
import type { Block } from './index'

/** 區塊的簡短寫法：文字區塊只留原文 */
const brief = (block: Block): unknown => {
  switch (block.type) {
    case 'heading':
      return `h${block.level} ${block.content.source}`
    case 'paragraph':
      return block.content.source
    case 'list':
      return block.items.map((item) => ({ [item.marker]: item.children.map(brief) }))
    case 'quote':
      return { quote: block.children.map(brief) }
    case 'code':
      return { [block.fence + block.language]: block.text }
    case 'table':
      return block
  }
}
const parse = (text: string) => parseMarkdown(text).blocks.map(brief)

/** 去掉清單項目的縮排寬度，輸出時會重新決定 */
const withoutIndent = (document: unknown) => JSON.parse(JSON.stringify(document, (key, value) => (key === 'indent' ? undefined : value)))

/** 輸出再解析後結構不變 */
const expectStable = (text: string) => {
  const document = parseMarkdown(text)
  expect(withoutIndent(parseMarkdown(stringifyMarkdown(document)))).toEqual(withoutIndent(document))
}

describe('標題', () => {
  it('1～6 級，允許行首 3 個空白與空標題', () => {
    const text = '# 一\n## 二\n### 三\n#### 四\n##### 五\n   ###### 六\n##\n'
    expect(parse(text)).toEqual(['h1 一', 'h2 二', 'h3 三', 'h4 四', 'h5 五', 'h6 六', 'h2 '])
    expect(stringifyMarkdown(parseMarkdown('# 一\n## 二\n內文'))).toBe('# 一\n\n## 二\n內文\n')
    expectStable(text)
  })

  it('7 個 #、# 後面沒有空白時是文字', () => {
    expect(parse('####### 七\n#標籤')).toEqual(['####### 七\n#標籤'])
  })
})

describe('段落', () => {
  it('連續的行是同一段，空行分段，去掉各行前後空白', () => {
    const text = '甲\n  乙  \n\n\n丙'
    expect(parse(text)).toEqual(['甲\n乙', '丙'])
    expect(stringifyMarkdown(parseMarkdown(text))).toBe('甲\n乙\n\n丙\n')
    expectStable(text)
  })

  it.each(['# 不是標題', '- 不是清單', '* x', '+ x', '-', '> 不是引用', '>x', '``` x', '~~~'])('行開頭加上跳脫：%s', (line) => {
    const text = stringifyMarkdown({ blocks: [{ type: 'paragraph', content: { source: `甲\n${line}`, inline: [] } }] })
    expect(text).toBe(`甲\n\\${line}\n`)
    expect(parse(text)).toEqual([`甲\n${line}`])
  })

  it('編號的跳脫加在點號前', () => {
    const text = stringifyMarkdown({ blocks: [{ type: 'paragraph', content: { source: '1. 甲\n2) 乙', inline: [] } }] })
    expect(text).toBe('1\\. 甲\n2\\) 乙\n')
    expect(parse(text)).toEqual(['1. 甲\n2) 乙'])
  })

  it('段落中的「2026. 」不是清單，其他區塊語法保留為文字', () => {
    expect(parse('時間\n2026. 年')).toEqual(['時間\n2026. 年'])
    expect(parse('甲\n---\n<b>乙</b>')).toEqual(['甲\n---\n<b>乙</b>'])
  })

  it('Windows 換行', () => {
    expect(parse('# 甲\r\n乙\r\n')).toEqual(['h1 甲', '乙'])
  })
})

describe('清單', () => {
  it('縮排成為下一層，減少縮排回到上層', () => {
    const text = '- 甲\n  - 乙\n    - 丙\n  - 丁\n- 戊\n'
    expect(parse(text)).toEqual([[{ '-': ['甲', [{ '-': ['乙', [{ '-': ['丙'] }]] }, { '-': ['丁'] }]] }, { '-': ['戊'] }]])
    expect(stringifyMarkdown(parseMarkdown(text))).toBe(text)
  })

  it('縮排 1 個空白或 tab 也是下一層', () => {
    expect(parse('- 甲\n - 乙\n- 丙\n\t- 丁')).toEqual([[{ '-': ['甲', [{ '-': ['乙'] }]] }, { '-': ['丙', [{ '-': ['丁'] }]] }]])
  })

  it('有序清單保留編號，內容依記號寬度縮排', () => {
    const text = '3. 甲\n   - 乙\n10. 丙\n    丁\n'
    expect(parseMarkdown(text).blocks).toMatchObject([{ type: 'list', ordered: true }])
    expect(parse(text)).toEqual([[{ '3.': ['甲', [{ '-': ['乙'] }]] }, { '10.': ['丙\n丁'] }]])
    expect(stringifyMarkdown(parseMarkdown(text))).toBe(text)
  })

  it('換了記號就是另一個清單', () => {
    expect(parse('- 甲\n* 乙\n1. 丙')).toEqual([[{ '-': ['甲'] }], [{ '*': ['乙'] }], [{ '1.': ['丙'] }]])
    expectStable('- 甲\n* 乙\n1. 丙')
  })

  it('項目可以有多個段落、引用、程式碼區塊與標題', () => {
    const text = '- 甲\n\n  乙\n  > 引用\n\n  ```js\n    a\n\n  b\n  ```\n\n  ## 標題\n- 丙\n'
    expect(parse(text)).toEqual([
      [{ '-': ['甲', '乙', { quote: ['引用'] }, { '```js': '  a\n\nb\n' }, 'h2 標題'] }, { '-': ['丙'] }],
    ])
    expect(stringifyMarkdown(parseMarkdown(text))).toBe(text)
  })

  it('空項目、第一個內容不是段落的項目', () => {
    expect(parse('-\n- 甲')).toEqual([[{ '-': [] }, { '-': ['甲'] }]])
    expect(parse('-\n  ```\n  a\n  ```')).toEqual([[{ '-': [{ '```': 'a\n' }] }]])
    expectStable('-\n  ```\n  a\n  ```\n-\n  - 甲')
  })

  it('記號後面沒有文字、下一行才是段落', () => {
    expect(parse('-\n  甲')).toEqual([[{ '-': ['\n甲'] }]])
    expect(stringifyMarkdown(parseMarkdown('-\n  甲\n- 乙'))).toBe('-\n  甲\n- 乙\n')
  })

  it('項目記下記號前的縮排寬度', () => {
    expect(parseMarkdown('- 甲\n\t- 乙').blocks).toMatchObject([
      { items: [{ indent: 0, children: [{}, { type: 'list', items: [{ indent: 2 }] }] }] },
    ])
  })

  it('空行後沒有縮排的段落不屬於清單', () => {
    expect(parse('- 甲\n\n乙')).toEqual([[{ '-': ['甲'] }], '乙'])
    expectStable('- 甲\n  - 乙\n\n  丙\n\n丁')
  })

  it('5000 層的清單也能解析與輸出', () => {
    const text = Array.from({ length: 5000 }, (_, i) => `${'  '.repeat(i)}- ${i}\n`).join('')
    expect(stringifyMarkdown(parseMarkdown(text)) === text).toBe(true)
  })
})

describe('引用', () => {
  it('內容可以是任何區塊，原文保留縮排與空行', () => {
    const text = '> # 甲\n>\n>   乙\n> - 丙\n> > 丁\n'
    expect(parse(text)).toEqual([{ quote: ['h1 甲', '乙', [{ '-': ['丙'] }], { quote: ['丁'] }] }])
    expect(parseMarkdown(text).blocks[0]).toMatchObject({ source: '# 甲\n\n  乙\n- 丙\n> 丁' })
    expect(stringifyMarkdown(parseMarkdown(text))).toBe(text)
  })

  it('只包含 > 開頭的行，空行分成兩個引用', () => {
    expect(parse('>甲\n乙')).toEqual([{ quote: ['甲'] }, '乙'])
    expect(parse('> 甲\n\n> 乙')).toEqual([{ quote: ['甲'] }, { quote: ['乙'] }])
    expectStable('> 甲\n乙\n> 丙\n\n> 丁')
  })

  it('一行有大量的 > 時不會花費過長時間', () => {
    const text = `${'>'.repeat(100_000)} 甲`
    expect(stringifyMarkdown(parseMarkdown(text)).length).toBeGreaterThan(100_000)
  })
})

describe('程式碼區塊', () => {
  it('區塊內的 #、>、- 行不是標題、引用、清單', () => {
    const text = '```ts\n# a\n> b\n- c\n\n  d\n```\n'
    expect(parse(text)).toEqual([{ '```ts': '# a\n> b\n- c\n\n  d\n' }])
    expect(stringifyMarkdown(parseMarkdown(text))).toBe(text)
  })

  it('~~~ 與較長的記號：要同樣記號且不短於開頭才結束', () => {
    const text = '~~~~\n```\n~~~\n~~~~\n甲\n'
    expect(parse(text)).toEqual([{ '~~~~': '```\n~~~\n' }, '甲'])
    expect(stringifyMarkdown(parseMarkdown(text))).toBe(text)
  })

  it('空的區塊與只有一個空行的區塊不同', () => {
    expect(parse('```\n```')).toEqual([{ '```': '' }])
    expect(parse('```\n\n```')).toEqual([{ '```': '\n' }])
    expectStable('```\n```\n```\n\n```')
  })

  it('沒有結尾記號時延續到最後，輸出時補上', () => {
    expect(parse('```\na\n# b')).toEqual([{ '```': 'a\n# b\n' }])
    expect(stringifyMarkdown(parseMarkdown('```\na'))).toBe('```\na\n```\n')
  })

  it('` 的語言名稱中不能有 `', () => {
    expect(parse('```a``` 乙')).toEqual(['```a``` 乙'])
  })

  it('內容含有同樣的記號時，輸出改用較長的記號', () => {
    expect(stringifyMarkdown({ blocks: [{ type: 'code', fence: '```', language: '', text: '```' }] })).toBe('````\n```\n````\n')
  })
})

describe('splitCodeBlocks', () => {
  it('切成程式碼區塊與其他文字，以換行接回就是原文', () => {
    const text = '甲\n# 乙\n```js\n# a\n\n```\n```\nb\n```\n\n    ```\n~~~\n沒有結尾'
    const parts = splitCodeBlocks(text)
    expect(parts).toEqual([
      { code: false, closed: false, text: '甲\n# 乙' },
      { code: true, closed: true, text: '```js\n# a\n\n```' },
      { code: true, closed: true, text: '```\nb\n```' },
      { code: false, closed: false, text: '\n    ```' },
      { code: true, closed: false, text: '~~~\n沒有結尾' },
    ])
    expect(parts.map((part) => part.text).join('\n')).toBe(text)
  })
})

describe('圖片', () => {
  it('標題與段落中的圖片', () => {
    const text = '# 圖 ![替代 文字](images/1.png)\n![](a.png) 說明\n'
    expect(parseMarkdown(text).blocks).toMatchObject([
      { content: { inline: [{ type: 'text', text: '圖 ' }, { type: 'image', path: 'images/1.png', alt: '替代 文字' }] } },
      { content: { inline: [{ type: 'image', path: 'a.png', alt: '' }, { type: 'text', text: ' 說明' }] } },
    ])
    expect(stringifyMarkdown(parseMarkdown(text))).toBe(text)
  })
})

it('空白文字沒有區塊', () => {
  expect(parse(' \n\n')).toEqual([])
  expect(stringifyMarkdown({ blocks: [] })).toBe('')
})

it('隨機組合的 Markdown 輸出再解析後結構不變', () => {
  const parts = ['# ', '- ', '1. ', '2) ', '> ', '```', '~~~', '\\', '甲', 'b', ' ', '  ', '\n', '\n', '\n\n', '\t']
  let seed = 1
  const next = () => (seed = (seed * 48271) % 2147483647)
  for (let i = 0; i < 5000; i++) {
    expectStable(Array.from({ length: 1 + (next() % 20) }, () => parts[next() % parts.length]).join(''))
  }
})

describe('程式碼區塊的結尾記號', () => {
  it('後面有全形空白時不是結尾記號', () => {
    expect(splitCodeBlocks('```\na\n```　')).toEqual([{ code: true, closed: false, text: '```\na\n```　' }])
  })

  it('內容有縮排的記號行時，輸出較長的記號', () => {
    const code: Block = { type: 'code', fence: '```', language: '', text: '  ```\n' }
    expect(stringifyMarkdown({ blocks: [code] })).toBe('````\n  ```\n````\n')
  })
})
