import { useState } from 'react'
import type { LatexCategory } from '../../core/latexCommands'

/** 編輯面板可以展開的選項：標題列的顯示模式、位置，底部那一列的「轉為…」、備註類型、公式的符號；一次只展開一個 */
export type PanelMenuKind = 'mode' | 'position' | 'convert' | 'noteType' | LatexCategory

export interface PanelMenu {
  kind: PanelMenuKind | null
  /** 以快捷鍵展開 */
  byKey: boolean
  toggle: (kind: PanelMenuKind, byKey?: boolean) => void
  close: () => void
}

/** available：目前按得到的選項；按鈕換掉時（例如取消選取後沒有「轉為…」）一起收起 */
export function usePanelMenu(available: (kind: PanelMenuKind) => boolean): PanelMenu {
  const [open, setOpen] = useState<{ kind: PanelMenuKind; byKey: boolean } | null>(null)
  if (open && !available(open.kind)) setOpen(null)
  return {
    kind: open?.kind ?? null,
    byKey: open?.byKey ?? false,
    toggle: (kind, byKey = false) => setOpen(open?.kind === kind ? null : { kind, byKey }),
    close: () => setOpen(null),
  }
}
