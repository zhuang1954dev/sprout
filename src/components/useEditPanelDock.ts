import { useState } from 'react'
import type { EditPanelDock } from '../storage/editPanelDock'
import { createEditPanelDockStorage } from '../storage/editPanelDock'

const dockStorage = createEditPanelDockStorage()

/** 編輯面板的位置與大小：沿用這台裝置上次的設定，修改時記住 */
export function useEditPanelDock(): [EditPanelDock, (patch: Partial<EditPanelDock>) => void] {
  const [dock, setDock] = useState(() => dockStorage.get())
  return [
    dock,
    (patch) => {
      const next = { ...dock, ...patch }
      dockStorage.set(next)
      setDock(next)
    },
  ]
}
