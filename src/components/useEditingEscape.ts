import { useEffect, useState } from 'react'
import type { EditorStore } from '../store/editorStore'
import { useEditorState } from '../store/useEditor'
import { commitEditing, registerEscapeLayer } from './editorBridge'

/** 畫布上的面板按 Esc 時依開啟順序關閉：編輯中才開啟的面板比編輯先關閉，否則先結束編輯 */
export function useEditingEscape(store: EditorStore, onClose: () => void) {
  const { session } = useEditorState(store)
  const [openedWhileEditing] = useState(() => store.getState().session !== null)
  /** 直接換成編輯其他項目時仍算同一段編輯；結束編輯後再進入的不算 */
  const [ended, setEnded] = useState(false)
  if (!session && !ended) setEnded(true)
  const aboveEditing = openedWhileEditing && !ended

  useEffect(() => (aboveEditing ? registerEscapeLayer(onClose) : undefined), [aboveEditing, onClose])

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented || e.isComposing) return
      const { connecting, moving, widthPicks, session: editing } = store.getState()
      if (connecting || moving || widthPicks) return
      e.preventDefault()
      if (editing && !aboveEditing) commitEditing()
      else onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [store, onClose, aboveEditing])
}
