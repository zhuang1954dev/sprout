import { describe, expect, it } from 'vitest'
import { closesFence, codeBlockRanges, openFence } from './codeBlock'

describe('程式碼區塊記號', () => {
  it('``` 或 ~~~ 開頭，可以寫語言名稱，行首最多 3 個空白', () => {
    expect(openFence('```js')).toEqual({ char: '`', length: 3 })
    expect(openFence('   ~~~~')).toEqual({ char: '~', length: 4 })
    expect(openFence('    ```')).toBeNull()
    expect(openFence('``')).toBeNull()
    expect(openFence('``` a`b')).toBeNull()
  })

  it('結尾記號同字元、長度不短於開頭，後面只能有空白', () => {
    const fence = { char: '`', length: 4 } as const
    expect(closesFence('````', fence)).toBe(true)
    expect(closesFence('`````  ', fence)).toBe(true)
    expect(closesFence('```', fence)).toBe(false)
    expect(closesFence('~~~~', fence)).toBe(false)
    expect(closesFence('```` js', fence)).toBe(false)
  })
})

describe('codeBlockRanges', () => {
  it('記號行之間是程式碼區塊；沒有結尾時延續到最後', () => {
    const text = 'a\n```\nx\n```\nb\n~~~\ny'
    expect(codeBlockRanges(text)).toEqual([
      { start: 2, end: 11, fences: [[2, 5], [8, 11]] },
      { start: 14, end: 19, fences: [[14, 17]] },
    ])
  })

  it('備註行的記號去掉 > 再判斷，換成非備註行時結束', () => {
    const text = '> ```\n> x\ny'
    expect(codeBlockRanges(text)).toEqual([{ start: 0, end: 9, fences: [[0, 5]] }])
  })
})
