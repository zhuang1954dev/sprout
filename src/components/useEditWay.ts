import { useState } from 'react'
import type { EditWay } from '../core/editWay'
import { resolveEditWay } from '../core/editWay'
import { createEditWayStorage } from '../storage/editWay'
import { isMobile } from './mobile'

const wayStorage = createEditWayStorage()

/** 編輯方式：沿用這台裝置上次的選擇，修改時記住 */
export function useEditWay(): [EditWay, (patch: Partial<EditWay>) => void] {
  const [saved, setSaved] = useState(() => wayStorage.get())
  return [
    resolveEditWay(saved, isMobile()),
    (patch) => {
      const next = { ...saved, ...patch }
      wayStorage.set(next)
      setSaved(next)
    },
  ]
}
