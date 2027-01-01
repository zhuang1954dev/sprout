import { useState } from 'react'
import { createDocumentViewStorage } from '../../storage/documentView'

const viewStorage = createDocumentViewStorage()

/** 整張 Markdown 有沒有開著：沿用這台裝置上次的狀態，改變時記住 */
export function useDocumentView(): [boolean, (open: boolean) => void] {
  const [open, setOpen] = useState(() => viewStorage.get())
  return [
    open,
    (next) => {
      viewStorage.set(next)
      setOpen(next)
    },
  ]
}
