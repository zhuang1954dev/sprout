import { useState } from 'react'
import type { EditWay } from '../core/editWay'
import { rememberedWay, resolveEditWay } from '../core/editWay'
import type { EditWayTarget } from '../storage/editWay'
import { createEditWayStorage } from '../storage/editWay'
import { isMobile } from './mobile'

const storages = { item: createEditWayStorage('item'), document: createEditWayStorage('document') }

/** 編輯節點或整張 Markdown 的編輯方式：沿用這台裝置上次的選擇，修改時記住；手機的「只有結果」只用到 session（這次編輯）結束 */
export function useEditWay(target: EditWayTarget, session: string | null): [EditWay, (patch: Partial<EditWay>) => void] {
  const [saved, setSaved] = useState(() => storages[target].get())
  const [resultOnly, setResultOnly] = useState<string | null>(null)
  if (resultOnly !== null && resultOnly !== session) setResultOnly(null)
  return [
    resolveEditWay(saved, isMobile(), resultOnly !== null),
    (patch) => {
      if (patch.mode) setResultOnly(isMobile() && patch.mode === 'render' ? session : null)
      const next = rememberedWay(saved, patch, isMobile())
      storages[target].set(next)
      setSaved(next)
    },
  ]
}
