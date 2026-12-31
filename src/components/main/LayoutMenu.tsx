import { useRef, useState } from 'react'
import type { Layout } from '../../core/model'
import type { EditorStore } from '../../store/editorStore'
import { currentCanvas } from '../../store/editorStore'
import { useEditorState } from '../../store/useEditor'
import { saveEditing } from '../editorBridge'
import { ActionButton } from '../page/ActionButton'
import { PopoverItem } from '../page/PopoverItem'
import { useShortcutCommand } from '../shortcutCommands'
import { useShortcutKeys, withKey } from '../shortcutKeys'
import { DropMenu } from './DropMenu'

const LAYOUTS: { layout: Layout; label: string }[] = [
  { layout: 'mindmap', label: '心智圖' },
  { layout: 'logic', label: '邏輯圖' },
]

/** 左上角的版面圖示：選擇心智圖或邏輯圖 */
export function LayoutMenu({ store }: { store: EditorStore }) {
  const button = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  const keys = useShortcutKeys()
  const current = currentCanvas(useEditorState(store)).layout
  useShortcutCommand('toggleLayout', () => store.setLayout(current === 'mindmap' ? 'logic' : 'mindmap'))

  return (
    <>
      <ActionButton
        ref={button}
        icon={current}
        label="版面"
        title={withKey('切換心智圖／邏輯圖', keys, 'toggleLayout')}
        layout="iconNarrow"
        active={open}
        expanded={open}
        onClick={() => setOpen(true)}
      />
      {open && (
        <DropMenu label="版面" anchor={button} align="button" onClose={() => setOpen(false)} className="w-50">
          <div className="p-1.5">
            {LAYOUTS.map(({ layout, label }) => (
              <PopoverItem
                key={layout}
                icon={layout}
                label={label}
                note={layout === current ? '使用中' : undefined}
                active={layout === current}
                onClick={() => {
                  setOpen(false)
                  if (layout === current) return
                  saveEditing()
                  store.setLayout(layout)
                }}
              />
            ))}
          </div>
        </DropMenu>
      )}
    </>
  )
}
