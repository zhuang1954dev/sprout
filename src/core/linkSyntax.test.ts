import { describe, expect, it } from 'vitest'
import { parseInline } from './inlineMarks'
import { nextSlot } from './latexInput'
import { textToFormula } from './plainTextFormula'
import {
  canvasLinkUrl,
  escapeLinkLabel,
  findLinkAt,
  formatLink,
  insertUrlAt,
  parseCanvasLink,
  remapCanvasLinks,
  sourceLinkLabel,
  unescapeLinkLabel,
} from './linkSyntax'

describe('findLinkAt', () => {
  const text = '看 [React](https://react.dev) 文件'
  const start = text.indexOf('[')
  const end = text.indexOf(')') + 1

  it('游標在連結內時回傳範圍、名稱與網址', () => {
    expect(findLinkAt(text, start + 2, start + 2)).toEqual({ start, end, label: 'React', url: 'https://react.dev' })
    expect(findLinkAt(text, end - 3, end - 3)?.start).toBe(start)
  })

  it('選取整段連結時回傳該連結', () => {
    expect(findLinkAt(text, start, end)?.url).toBe('https://react.dev')
  })

  it('游標在連結前後邊界或外面時回傳 null', () => {
    expect(findLinkAt(text, start, start)).toBeNull()
    expect(findLinkAt(text, end, end)).toBeNull()
    expect(findLinkAt(text, 0, 0)).toBeNull()
  })

  it('選取超出連結時回傳 null', () => {
    expect(findLinkAt(text, 0, end)).toBeNull()
  })

  it('多個連結時回傳游標所在的那一個', () => {
    const two = '[a](https://a.com) 和 [b](https://b.com)'
    expect(findLinkAt(two, two.indexOf('b'), two.indexOf('b'))?.label).toBe('b')
  })

  it('名稱含跳脫字元時保留原始文字', () => {
    const escaped = '[a\\]b](https://x.com)'
    expect(findLinkAt(escaped, 2, 2)?.label).toBe('a\\]b')
  })

  it('不合法的網址不算連結', () => {
    expect(findLinkAt('[a](ftp://x)', 1, 1)).toBeNull()
  })
})

describe('sourceLinkLabel', () => {
  it('保留行內格式與已有的跳脫，跳脫 ]、$ 與最後的 \\', () => {
    expect(sourceLinkLabel(' **重點**說明 ')).toBe('**重點**說明')
    expect(sourceLinkLabel('a\\]b')).toBe('a\\]b')
    expect(sourceLinkLabel('[1] `x`')).toBe('[1\\] `x`')
    expect(sourceLinkLabel('$a^2$ \\$5')).toBe('\\$a^2\\$ \\$5')
    expect(sourceLinkLabel('a\\')).toBe('a\\\\')
  })
})

describe('insertUrlAt', () => {
  const inserted = (text: string, from: number, to = from) => {
    const found = insertUrlAt(text, from, to)
    if (!found) return null
    const { edit, frame } = found
    const after = text.slice(0, edit.from) + edit.insert + text.slice(edit.to)
    const at = (pos: number) => `${after.slice(0, pos)}|${after.slice(pos)}`
    return [edit.caret, nextSlot([frame], edit.caret)!, nextSlot([frame], frame.slots[1])!].map(at)
  }

  it('沒有選取：游標在 [] 裡，下一格是 ()，再下一格是連結後面', () => {
    expect(inserted('看 文件', 2)).toEqual(['看 [|]()文件', '看 [](|)文件', '看 []()|文件'])
  })

  it('選取文字：成為顯示文字，游標在 () 裡', () => {
    expect(inserted('整理成訪談紀錄', 3, 7)?.[0]).toBe('整理成[訪談紀錄](|)')
    expect(inserted('整理成 訪談 後', 3, 7)?.[0]).toBe('整理成 [訪談](|) 後')
  })

  it('選取多行或圖片：不取代選取的內容，插入在後面', () => {
    expect(inserted('一\n二', 0, 3)?.[0]).toBe('一\n二[|]()')
    expect(inserted('a\uFFFC', 0, 2)?.[0]).toBe('a\uFFFC[|]()')
  })

  it('已經在連結語法裡時不插入；剛好在前後邊界時插入', () => {
    expect(insertUrlAt('[]()', 1, 1)).toBeNull()
    expect(insertUrlAt('[a\\]b](a.com)', 9, 9)).toBeNull()
    expect(insertUrlAt('[a](a.com)', 10, 10)).not.toBeNull()
  })
})

describe('formatLink', () => {
  it('產生連結語法，名稱前後的空白不留', () => {
    expect(formatLink('React', 'https://react.dev')).toBe('[React](https://react.dev)')
    expect(formatLink(' React ', 'https://react.dev')).toBe('[React](https://react.dev)')
  })

  it('含特殊符號的名稱與網址能被解析還原', () => {
    const label = 'a [b] (c) *d* `e` ~f~ \\g'
    const url = 'https://x.com/p%20a%281%29'
    const leaves = parseInline(formatLink(label, url))
    expect(leaves.map((leaf) => leaf.text).join('')).toBe(label)
    expect(leaves.every((leaf) => leaf.link === url)).toBe(true)
  })

  it('跳脫後不會被當成公式', () => {
    const link = formatLink('a [b] (c)', 'https://x.com')
    expect(textToFormula([{ type: 'text', text: link }])).toEqual([{ type: 'text', text: link }])
  })

  it('名稱中的換行改為空白', () => {
    expect(escapeLinkLabel('a\nb')).toBe('a b')
  })

  it('跳脫與還原互為反向', () => {
    const label = 'a [b] \\c*'
    expect(unescapeLinkLabel(escapeLinkLabel(label))).toBe(label)
  })
})

describe('畫布連結', () => {
  it('產生並解析畫布連結與節點連結', () => {
    expect(canvasLinkUrl({ canvasId: 'c1' })).toBe('canvas:c1')
    expect(canvasLinkUrl({ canvasId: 'c1', nodeId: 'n1' })).toBe('canvas:c1#n1')
    expect(parseCanvasLink('canvas:c1')).toEqual({ canvasId: 'c1' })
    expect(parseCanvasLink('canvas:c1#n1')).toEqual({ canvasId: 'c1', nodeId: 'n1' })
  })

  it('不是畫布連結時回傳 null', () => {
    expect(parseCanvasLink('https://a.com')).toBeNull()
    expect(parseCanvasLink('canvas:')).toBeNull()
    expect(parseCanvasLink('canvas:a#b#c')).toBeNull()
  })

  it('畫布連結顯示為可點擊連結，在連結內可找到', () => {
    const text = formatLink('架構', canvasLinkUrl({ canvasId: 'c1', nodeId: 'n1' }))
    expect(parseInline(text)).toEqual([{ text: '架構', start: 1, marks: [], link: 'canvas:c1#n1' }])
    expect(findLinkAt(text, 2, 2)?.url).toBe('canvas:c1#n1')
  })

  it('remapCanvasLinks 換掉連結中的畫布與節點 ID，其他文字不變', () => {
    const text = '見 [A](canvas:c1) 與 [B](canvas:c1#n1)、[C](https://a.com) canvas:c1'
    const result = remapCanvasLinks(text, new Map([['c1', 'C1']]), new Map([['n1', 'N1']]))
    expect(result).toBe('見 [A](canvas:C1) 與 [B](canvas:C1#N1)、[C](https://a.com) canvas:c1')
  })
})

