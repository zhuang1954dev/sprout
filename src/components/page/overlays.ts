import { useEffect, useRef } from 'react'
import type { ShortcutAction } from '../../core/shortcuts'
import { comboFromEvent, matchAction } from '../../core/shortcuts'
import { createOverlayStack } from '../../core/overlayStack'
import type { OverlayLayer } from '../../core/overlayStack'
import type { ShortcutStore } from '../../store/shortcutStore'
import { runShortcutCommand } from '../shortcutCommands'
import { isTextInput } from '../useShortcuts'

const stack = createOverlayStack()

/** 展開的小視窗與確認視窗開著時，快捷鍵都沒有作用 */
export const NO_SHORTCUTS: readonly ShortcutAction[] = []

/** 工作區只掛一次：有任何一層開著時，按鍵由最上層處理，不傳到畫布 */
export function useOverlayKeys(shortcuts: ShortcutStore) {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (stack.isEmpty()) return
      const onKey = stack.top()?.onKey
      if (onKey) {
        e.stopImmediatePropagation()
        onKey(e)
        return
      }
      // 輸入法選字中的按鍵（含 Esc）交給輸入法
      if (e.isComposing) return
      if (e.key === 'Escape') {
        e.stopImmediatePropagation()
        e.preventDefault()
        stack.closeTop()
        return
      }
      // 輸入框的按鍵交給輸入框；畫布本來就不處理輸入框中的按鍵
      if (isTextInput(e.target)) return
      e.stopImmediatePropagation()
      const action = matchAction(shortcuts.getState(), 'node', comboFromEvent(e))
      if (action && stack.allows(action) && runShortcutCommand(action)) e.preventDefault()
    }
    window.addEventListener('keydown', onKeyDown, true)
    return () => window.removeEventListener('keydown', onKeyDown, true)
  }, [shortcuts])
}

/** 開啟時加到最上層，關閉時移除；active 為 false 時不加入 */
export function useOverlay(layer: OverlayLayer, active = true) {
  const latest = useRef(layer)
  useEffect(() => {
    latest.current = layer
  })
  useEffect(() => {
    if (!active) return
    return stack.push({
      get close() {
        return latest.current.close
      },
      get shortcuts() {
        return latest.current.shortcuts
      },
      get onKey() {
        return latest.current.onKey
      },
    })
  }, [active])
}
