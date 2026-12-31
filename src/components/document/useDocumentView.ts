import { useState } from 'react'
import type { DocumentView } from '../../storage/documentView'
import { createDocumentViewStorage } from '../../storage/documentView'

const viewStorage = createDocumentViewStorage()

/** 整張 Markdown 有沒有開著與是否放大：沿用這台裝置上次的狀態，改變時記住 */
export function useDocumentView(): [DocumentView, (view: DocumentView) => void] {
  const [view, setView] = useState(() => viewStorage.get())
  return [
    view,
    (next) => {
      viewStorage.set(next)
      setView(next)
    },
  ]
}
