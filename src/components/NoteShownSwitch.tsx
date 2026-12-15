import type { NoteTarget } from '../core/note'
import type { EditorStore } from '../store/editorStore'
import { useShortcutKeys, withKey } from './shortcutKeys'

interface Props {
  store: EditorStore
  target: NoteTarget
  shown: boolean
}

/** 編輯中切換備註展開：每次切換算一步，仍在編輯中 */
export function NoteShownSwitch({ store, target, shown }: Props) {
  const keys = useShortcutKeys()
  return (
    <label className="ml-1 flex flex-none cursor-pointer items-center gap-1 text-12 text-subtle mobile:text-14">
      顯示備註
      <button
        type="button"
        role="switch"
        aria-checked={shown}
        aria-label="顯示備註"
        title={withKey(shown ? '隱藏備註' : '顯示備註', keys, 'toggleEditingNoteShown')}
        className="relative h-5 w-9 flex-none cursor-pointer rounded-full border-none bg-line p-0 after:absolute after:top-0.5 after:left-0.5 after:size-4 after:rounded-full after:bg-white after:shadow-segment after:transition-transform after:duration-(--motion-duration) after:delay-(--motion-delay) aria-checked:bg-accent aria-checked:after:translate-x-4"
        onClick={() => store.setEditingNoteShown(target, !shown)}
      />
    </label>
  )
}
