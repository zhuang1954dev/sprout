import type { RefObject } from 'react'
import { useEffect, useLayoutEffect, useRef } from 'react'
import { registerEscapeLayer } from '../editorBridge'
import { runMenuKey, usePanelMenuKeys } from '../page/menuKeys'
import { isTextInput } from '../useShortcuts'

export interface PanelOption {
  label: string
  /** 選項下方的小字 */
  caption?: string
  title?: string
  /** 目前的選項；動作類的選項沒有 */
  selected?: boolean
  run: () => void
}

/** 編輯區與它所在的面板以外的輸入框（例如搜尋）不受展開的選項影響 */
const inOtherInput = (target: EventTarget | null) =>
  isTextInput(target) && !(target as Element).closest('[data-panel="edit"], .mind-editor')

/** 編輯面板展開的選項：按鍵依「選單」情境，Esc 只收起選項 */
export function useOptionKeys(container: RefObject<HTMLElement | null>, onClose: () => void) {
  usePanelMenuKeys({
    accepts: (target) => !inOtherInput(target),
    onKey: (action, e) => runMenuKey(container.current, action, e.target),
  })
  const latest = useRef(onClose)
  useLayoutEffect(() => {
    latest.current = onClose
  })
  useEffect(() => registerEscapeLayer(() => latest.current()), [])
}
