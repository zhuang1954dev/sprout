import { describe, expect, it, vi } from 'vitest'
import { runMenuKey } from './menuKeys'

/** 測試環境沒有 DOM：只做出選單用到的部分 */
function createMenu(labels: string[]) {
  const ran: string[] = []
  const items = labels.map((label) => {
    const attributes = new Set<string>()
    return {
      label,
      hasAttribute: (name: string) => attributes.has(name),
      setAttribute: (name: string) => attributes.add(name),
      removeAttribute: (name: string) => attributes.delete(name),
      scrollIntoView: vi.fn(),
      click: () => ran.push(label),
    }
  })
  const marked = () => items.find((item) => item.hasAttribute('data-marked'))
  const menu = {
    querySelectorAll: () => items,
    querySelector: (selector: string) => (selector === '[data-marked]' ? (marked() ?? null) : null),
  } as unknown as HTMLElement
  return { menu, ran, marked: () => marked()?.label }
}

describe('runMenuKey', () => {
  it('還沒有標示時「執行」沒有作用，按鍵也不傳到文字或節點', () => {
    const { menu, ran, marked } = createMenu(['表格', '程式碼區塊'])
    expect(marked()).toBeUndefined()
    expect(runMenuKey(menu, 'runOption', null)).toBe(true)
    expect(runMenuKey(menu, 'runOption', null)).toBe(true)
    expect(ran).toEqual([])
  })

  it('第一次按「下一項」標示第一項，「執行」按下標示的項目', () => {
    const { menu, ran, marked } = createMenu(['表格', '程式碼區塊'])
    runMenuKey(menu, 'nextOption', null)
    expect(marked()).toBe('表格')
    runMenuKey(menu, 'nextOption', null)
    expect(marked()).toBe('程式碼區塊')
    runMenuKey(menu, 'runOption', null)
    expect(ran).toEqual(['程式碼區塊'])
  })
})
