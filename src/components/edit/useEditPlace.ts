import { useEffect, useState } from 'react'
import type { EditPlace } from '../../core/editPlace'
import { editPlaceOf } from '../../core/editPlace'
import { inputEditor, subscribeDraft } from '../editorBridge'

/** 最後輸入的編輯器（節點、關聯線的輸入框或面板）正在做的事，跟著游標與內容更新 */
export function useEditPlace(): EditPlace {
  const [place, setPlace] = useState<EditPlace>('typing')
  useEffect(() => {
    const read = () => {
      const editor = inputEditor()
      if (editor?.text && editor.selection) setPlace(editPlaceOf(editor.text(), ...editor.selection()))
    }
    read()
    document.addEventListener('selectionchange', read)
    const unsubscribe = subscribeDraft(read)
    return () => {
      document.removeEventListener('selectionchange', read)
      unsubscribe()
    }
  }, [])
  return place
}
