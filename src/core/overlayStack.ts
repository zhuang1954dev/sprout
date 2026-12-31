import type { ShortcutAction } from './shortcuts'

/** 開啟中的一層：整頁、展開的小視窗、確認視窗、原位改名等 */
export interface OverlayLayer {
  /** 按 Esc 時關閉這一層；省略時按 Esc 沒有作用（例如沒有開啟檔案時的「所有檔案」） */
  close?: () => void
  /** 這一層有作用的快捷鍵；省略時沿用下面一層 */
  shortcuts?: readonly ShortcutAction[]
  /** 攔下所有按鍵，由這一層自己處理（例如錄製快捷鍵） */
  onKey?: (e: KeyboardEvent) => void
}

/** 開啟中的各層，依開啟順序排列；按 Esc 時由後往前關閉，一次一層 */
export function createOverlayStack<Layer extends OverlayLayer>() {
  const layers: Layer[] = []
  return {
    /** 加到最上層；回傳的函式移除這一層 */
    push(layer: Layer): () => void {
      layers.push(layer)
      return () => {
        const index = layers.indexOf(layer)
        if (index >= 0) layers.splice(index, 1)
      }
    },
    isEmpty: () => layers.length === 0,
    top: (): Layer | undefined => layers.at(-1),
    closeTop: () => layers.at(-1)?.close?.(),
    /** 快捷鍵目前有沒有作用：以最上面有指定的那一層為準 */
    allows: (action: ShortcutAction): boolean => layers.findLast((layer) => layer.shortcuts !== undefined)?.shortcuts?.includes(action) ?? false,
  }
}

export type OverlayStack = ReturnType<typeof createOverlayStack>
