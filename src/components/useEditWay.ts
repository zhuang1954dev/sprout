import { useState } from 'react'
import type { EditWay } from '../core/editWay'
import { resolveEditWay } from '../core/editWay'
import type { EditWayTarget } from '../storage/editWay'
import { createEditWayStorage } from '../storage/editWay'
import { isMobile } from './mobile'

const storages = { item: createEditWayStorage('item'), document: createEditWayStorage('document') }

/** 編輯節點或整張 Markdown 的編輯方式：沿用這台裝置上次的選擇，修改時記住 */
export function useEditWay(target: EditWayTarget): [EditWay, (patch: Partial<EditWay>) => void] {
  const [saved, setSaved] = useState(() => storages[target].get())
  return [
    resolveEditWay(saved, isMobile()),
    (patch) => {
      const next = { ...saved, ...patch }
      storages[target].set(next)
      setSaved(next)
    },
  ]
}
