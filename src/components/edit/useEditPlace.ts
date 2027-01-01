import { useEffect, useState } from 'react'
import type { EditPlace } from '../../core/editPlace'
import { editPlaceOf } from '../../core/editPlace'
import type { EditingFormula } from '../../core/latexContext'
import { formulaAt } from '../../core/latexContext'
import { inputEditor, subscribeDraft } from '../editorBridge'

interface EditSpot {
  place: EditPlace
  /** 游標所在的公式與它的原始碼（含 $） */
  formula: (EditingFormula & { source: string }) | null
  /** 游標在剛插入的網址語法裡，還沒填完 */
  inUrl: boolean
}

const sameSpot = (a: EditSpot, b: EditSpot) => a.place === b.place && a.inUrl === b.inUrl && a.formula?.start === b.formula?.start && a.formula?.source === b.formula?.source

const TYPING: EditSpot = { place: 'typing', formula: null, inUrl: false }

/** 最後輸入的編輯器（節點、關聯線的輸入框或面板）正在做的事，跟著游標與內容更新；active 為 false 時不追蹤 */
export function useEditPlace(active = true): EditSpot {
  const [spot, setSpot] = useState<EditSpot>(TYPING)
  useEffect(() => {
    if (!active) return
    const read = () => {
      const editor = inputEditor()
      if (!editor?.text || !editor.selection) return
      const text = editor.text()
      const [start, end] = editor.selection()
      const place = editPlaceOf(text, start, end)
      const formula = place === 'formula' ? formulaAt(text, start, end) : null
      const next = { place, formula: formula && { ...formula, source: text.slice(formula.start, formula.end) }, inUrl: editor.inUrl?.() ?? false }
      setSpot((current) => (sameSpot(current, next) ? current : next))
    }
    read()
    document.addEventListener('selectionchange', read)
    const unsubscribe = subscribeDraft(read)
    return () => {
      document.removeEventListener('selectionchange', read)
      unsubscribe()
    }
  }, [active])
  return active ? spot : TYPING
}
