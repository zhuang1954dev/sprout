import { useState } from 'react'
import { createPanelMaximizedStorage } from '../../storage/panelMaximized'

const maximizedStorage = createPanelMaximizedStorage()

/** 編輯面板是否放大：沿用這台裝置上次關閉時的狀態，改變時記住 */
export function usePanelMaximized(): [boolean, (maximized: boolean) => void] {
  const [maximized, setMaximized] = useState(() => maximizedStorage.get())
  return [
    maximized,
    (next) => {
      maximizedStorage.set(next)
      setMaximized(next)
    },
  ]
}
