import { useEffect } from 'react'
import type { ShortcutAction } from '../core/shortcuts'

/** 由畫布以外的元件（固定的按鈕、輸入框等）提供的快捷鍵動作；回傳 false 表示目前沒有作用（例如對應的按鈕停用） */
export type ShortcutCommand = () => boolean | void

const commands = new Map<ShortcutAction, ShortcutCommand>()

/** 註冊動作；回傳的函式取消註冊（只取消自己註冊的那一個） */
export function registerShortcutCommand(action: ShortcutAction, run: ShortcutCommand): () => void {
  commands.set(action, run)
  return () => {
    if (commands.get(action) === run) commands.delete(action)
  }
}

/** 執行已註冊的動作；沒有註冊或沒有作用時回傳 false */
export function runShortcutCommand(action: ShortcutAction): boolean {
  const run = commands.get(action)
  if (!run) return false
  return run() !== false
}

/** 每次 render 以最新的函式重新註冊，元件卸載時取消 */
export function useShortcutCommand(action: ShortcutAction, run: ShortcutCommand): void {
  useEffect(() => registerShortcutCommand(action, run))
}
