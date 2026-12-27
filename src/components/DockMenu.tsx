import type { ShortcutAction } from '../core/shortcuts'
import type { DockSide } from './dockLayout'
import { ItemMenu } from './ItemMenu'
import { isMobile } from './mobile'
import { useShortcutCommand } from './shortcutCommands'
import { useShortcutKeys, withKey } from './shortcutKeys'

const DOCKS: { side: DockSide; label: string; icon: 'dockRight' | 'dockLeft' | 'dockBottom'; action: ShortcutAction }[] = [
  { side: 'right', label: '右', icon: 'dockRight', action: 'dockEditRight' },
  { side: 'left', label: '左', icon: 'dockLeft', action: 'dockEditLeft' },
  { side: 'bottom', label: '下', icon: 'dockBottom', action: 'dockEditBottom' },
]

/** 編輯面板標題列的位置按鈕與選單，以及切換位置的快捷鍵；手機固定全螢幕，不顯示也沒有作用 */
export function DockMenu({ value, onChange }: { value: DockSide; onChange: (side: DockSide) => void }) {
  const keys = useShortcutKeys()
  const move = (side: DockSide) => () => {
    if (isMobile()) return false
    onChange(side)
  }
  useShortcutCommand('dockEditRight', move('right'))
  useShortcutCommand('dockEditLeft', move('left'))
  useShortcutCommand('dockEditBottom', move('bottom'))
  return (
    <span className="contents mobile:hidden">
      <ItemMenu
        label="面板位置"
        icon={DOCKS.find((dock) => dock.side === value)!.icon}
        buttonClassName="mr-1 flex size-8.5 flex-none cursor-pointer items-center justify-center rounded-lg border-none bg-transparent p-0 text-icon hover:bg-hover"
        items={DOCKS.map(({ side, label, action }) => ({
          label: withKey(label, keys, action),
          checked: side === value,
          run: () => onChange(side),
        }))}
      />
    </span>
  )
}
