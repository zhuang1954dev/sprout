import type { EditPanelMode } from '../storage/editPanelMode'
import type { ShortcutAction } from '../core/shortcuts'
import { Icon } from './Icon'
import { useShortcutKeys, withKey } from './shortcutKeys'

const MODE_NAMES: Record<EditPanelMode, string> = { source: '原始碼', render: '渲染結果', both: '原始碼與渲染結果' }
const MODE_ICONS = { source: 'source', render: 'preview', both: 'split' } as const
const MODES = Object.keys(MODE_NAMES) as EditPanelMode[]
const MODE_ACTIONS: Record<EditPanelMode, ShortcutAction> = { source: 'showSource', render: 'showRender', both: 'showBoth' }
/** 編輯面板與備註面板標題列的顯示模式圖示 */
export function ModeSwitch({ mode, onChange }: { mode: EditPanelMode; onChange: (mode: EditPanelMode) => void }) {
  const keys = useShortcutKeys()
  return (
    <div role="group" aria-label="顯示模式" className="mr-1 flex rounded-lg bg-segment p-0.75">
      {MODES.map((item) => (
        <button
          key={item}
          type="button"
          aria-pressed={mode === item}
          aria-label={MODE_NAMES[item]}
          title={withKey(MODE_NAMES[item], keys, MODE_ACTIONS[item])}
          className="flex size-7 cursor-pointer items-center justify-center rounded-md border-none bg-transparent p-0 text-subtle aria-pressed:bg-white aria-pressed:text-ink aria-pressed:shadow-segment"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => onChange(item)}
        >
          <Icon name={MODE_ICONS[item]} size={16} />
        </button>
      ))}
    </div>
  )
}
