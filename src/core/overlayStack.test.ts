import { describe, expect, it } from 'vitest'
import { createOverlayStack } from './overlayStack'

describe('overlayStack', () => {
  it('依開啟順序由後往前關閉，一次一層', () => {
    const stack = createOverlayStack()
    const closed: string[] = []
    const open = (name: string) => {
      const remove = stack.push({
        close: () => {
          closed.push(name)
          remove()
        },
      })
    }
    open('設定')
    open('確認視窗')
    stack.closeTop()
    expect(closed).toEqual(['確認視窗'])
    stack.closeTop()
    expect(closed).toEqual(['確認視窗', '設定'])
    expect(stack.isEmpty()).toBe(true)
    stack.closeTop()
    expect(closed).toHaveLength(2)
  })

  it('最上層不能用 Esc 關閉時，不會關到下面一層', () => {
    const stack = createOverlayStack()
    let closed = false
    stack.push({ close: () => (closed = true) })
    stack.push({})
    stack.closeTop()
    expect(closed).toBe(false)
  })

  it('快捷鍵以最上面有指定的那一層為準，沒有指定時沿用下面一層', () => {
    const stack = createOverlayStack()
    expect(stack.allows('newFile')).toBe(false)
    stack.push({ shortcuts: ['newFile'] })
    const removeSelection = stack.push({})
    expect(stack.allows('newFile')).toBe(true)
    expect(stack.allows('deleteNode')).toBe(false)
    removeSelection()
    const removeDialog = stack.push({ shortcuts: [] })
    expect(stack.allows('newFile')).toBe(false)
    removeDialog()
    expect(stack.allows('newFile')).toBe(true)
  })
})
