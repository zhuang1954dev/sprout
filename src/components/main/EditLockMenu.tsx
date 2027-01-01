import { useRef, useState } from 'react'
import { resolveEditLock } from '../../core/editLock'
import { EDIT_LOCKS } from '../../core/model'
import type { EditLock } from '../../core/model'
import type { EditorStore } from '../../store/editorStore'
import { currentCanvas } from '../../store/editorStore'
import { useEditorState } from '../../store/useEditor'
import { useAnimation } from '../animationContext'
import { EDIT_LOCK_OPTIONS } from '../editLockOptions'
import { saveEditing } from '../editorBridge'
import { Icon } from '../Icon'
import { isMobile } from '../mobile'
import { OptionCard } from '../page/OptionCard'
import { useShortcutCommand } from '../shortcutCommands'
import { useShortcutKeys, withKey } from '../shortcutKeys'
import { DropMenu } from './DropMenu'

const LABEL = '編輯時節點置中'

/** 左下角的鎖頭：選擇目前畫布的「編輯時節點置中」，只用於桌面 */
export function EditLockMenu({ store }: { store: EditorStore }) {
  const button = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  const keys = useShortcutKeys()
  const own = currentCanvas(useEditorState(store)).editLock
  const { editLock: global } = useAnimation()
  const locked = resolveEditLock(own, global) !== 'none'
  useShortcutCommand('editLock', () => {
    if (isMobile()) return false
    setOpen(true)
  })

  const options: { value: EditLock | undefined; name: string; description: string }[] = [
    { value: undefined, name: '跟著全域設定', description: `目前的全域設定：${EDIT_LOCK_OPTIONS[global].name}` },
    ...EDIT_LOCKS.map((value) => ({ value, ...EDIT_LOCK_OPTIONS[value] })),
  ]

  return (
    <>
      <button
        ref={button}
        type="button"
        aria-label={LABEL}
        aria-expanded={open}
        title={withKey(LABEL, keys, 'editLock')}
        className={`flex h-9 flex-none cursor-pointer items-center gap-0.5 rounded-lg border-none px-1.5 ${
          locked || open ? 'bg-accent-soft text-accent-strong' : 'bg-transparent text-ink hover:bg-hover'
        }`}
        onClick={() => setOpen(true)}
      >
        <Icon name={locked ? 'lock' : 'unlock'} size={18} />
        <Icon name={open ? 'chevronDown' : 'chevronUp'} size={13} />
      </button>
      {open && (
        <DropMenu label={LABEL} anchor={button} up onClose={() => setOpen(false)} className="w-95">
          <div className="flex min-h-0 flex-col gap-2 overflow-y-auto p-3">
            <div className="text-14 font-bold">
              {LABEL} <span className="text-13 font-normal text-subtle">只影響這個畫布</span>
            </div>
            {options.map(({ value, name, description }) => (
              <OptionCard
                key={value ?? 'global'}
                name={name}
                description={description}
                selected={own === value}
                onClick={() => {
                  setOpen(false)
                  saveEditing()
                  store.setEditLock(value)
                }}
              />
            ))}
          </div>
        </DropMenu>
      )}
    </>
  )
}
