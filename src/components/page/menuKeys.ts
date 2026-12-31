import { useEffect, useRef } from 'react'
import type { MenuAction } from '../../core/menuMark'
import { markedIndex } from '../../core/menuMark'
import { isTextInput } from '../useShortcuts'

/** 選單中可以用方向鍵標示的項目；標示時加上 data-marked，由 MARKED 畫出外框 */
export const MENU_ITEM = { 'data-menu-item': true }
export const MARKED = 'data-marked:outline-2 data-marked:-outline-offset-2 data-marked:outline-accent'

/** 不是整層小視窗、和輸入框一起使用的選單 */
interface PanelMenu {
  /** 焦點在這裡時由選單處理按鍵 */
  accepts: (target: EventTarget | null) => boolean
  /** 省略時按鍵留給原本的地方（例如自動完成清單自己處理） */
  onKey?: (action: MenuAction, e: KeyboardEvent) => boolean
}

const panels: PanelMenu[] = []

/** 最後打開、而且可以處理這個按鍵的選單 */
export const topPanelMenu = (target: EventTarget | null) => panels.findLast((panel) => panel.accepts(target))

export function clearMark(menu: HTMLElement | null) {
  menu?.querySelector('[data-marked]')?.removeAttribute('data-marked')
}

/**
 * 打開時不標示；「上一項」「下一項」移動標示，「執行」按下標示的項目，沒有標示時沒有作用。
 * 回傳 false 時按鍵留給原本的地方。
 */
export function runMenuKey(menu: HTMLElement | null, action: MenuAction, target: EventTarget | null, keepRun = false): boolean {
  if (!menu) return false
  const items = [...menu.querySelectorAll<HTMLElement>('[data-menu-item]:not(:disabled)')]
  const marked = items.findIndex((item) => item.hasAttribute('data-marked'))
  if (action === 'runOption') {
    // 用 Tab 移到選單裡的按鈕時，按下該按鈕
    const chosen = menu.querySelector<HTMLElement>('button:focus-visible') ?? items[marked]
    chosen?.click()
    return chosen !== undefined || !(keepRun && isTextInput(target))
  }
  const next = items[markedIndex(marked, items.length, action === 'nextOption' ? 1 : -1)]
  clearMark(menu)
  menu.querySelector<HTMLElement>(':focus')?.blur()
  next?.setAttribute('data-marked', '')
  next?.scrollIntoView({ block: 'nearest' })
  return true
}

/** 開啟時登記，關閉時移除；依開啟順序，最後打開的優先 */
export function usePanelMenuKeys(panel: PanelMenu) {
  const latest = useRef(panel)
  useEffect(() => {
    latest.current = panel
  })
  useEffect(() => {
    const layer: PanelMenu = {
      accepts: (target) => latest.current.accepts(target),
      onKey: (action, e) => latest.current.onKey?.(action, e) ?? false,
    }
    panels.push(layer)
    return () => {
      panels.splice(panels.indexOf(layer), 1)
    }
  }, [])
}
