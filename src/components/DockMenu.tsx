import type { ShortcutAction } from '../core/shortcuts'
import type { EditPanelPosition } from '../storage/editPanelDock'
import { ItemMenu } from './ItemMenu'
import { isMobile } from './mobile'
import { useShortcutCommand } from './shortcutCommands'
import { useShortcutKeys, withKey } from './shortcutKeys'

const DOCKS: { position: EditPanelPosition; label: string; icon: 'dockRight' | 'dockLeft' | 'dockBottom' | 'dockFloat'; action: ShortcutAction }[] = [
  { position: 'right', label: '右', icon: 'dockRight', action: 'dockEditRight' },
  { position: 'left', label: '左', icon: 'dockLeft', action: 'dockEditLeft' },
  { position: 'bottom', label: '下', icon: 'dockBottom', action: 'dockEditBottom' },
  { position: 'floating', label: '浮動', icon: 'dockFloat', action: 'floatEdit' },
]

/** 編輯面板標題列的位置按鈕與選單，以及切換位置的快捷鍵；手機固定全螢幕，不顯示也沒有作用 */
export function DockMenu({ value, onChange }: { value: EditPanelPosition; onChange: (position: EditPanelPosition) => void }) {
  const keys = useShortcutKeys()
  const move = (position: EditPanelPosition) => () => {
    if (isMobile()) return false
    onChange(position)
  }
  useShortcutCommand('dockEditRight', move('right'))
  useShortcutCommand('dockEditLeft', move('left'))
  useShortcutCommand('dockEditBottom', move('bottom'))
  useShortcutCommand('floatEdit', move('floating'))
  return (
    <span className="contents mobile:hidden">
      <ItemMenu
        label="面板位置"
        icon={DOCKS.find((dock) => dock.position === value)!.icon}
        buttonClassName="mr-1 flex size-8.5 flex-none cursor-pointer items-center justify-center rounded-lg border-none bg-transparent p-0 text-icon hover:bg-hover"
        items={DOCKS.map(({ position, label, action }) => ({
          label: withKey(label, keys, action),
          checked: position === value,
          run: () => onChange(position),
        }))}
      />
    </span>
  )
}
