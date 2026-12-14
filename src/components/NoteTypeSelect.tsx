import type { NoteTarget } from '../core/note'
import { noteTypeOf } from '../core/noteTypes'
import type { EditorStore } from '../store/editorStore'
import { useNoteTypes } from './noteTypeContext'

interface Props {
  store: EditorStore
  target: NoteTarget
  /** 目前的類型 ID；類型已被刪除時顯示為無類型 */
  typeId: string | undefined
  className?: string
}

/** 編輯中選擇備註類型：每次選擇算一步，仍在編輯中 */
export function NoteTypeSelect({ store, target, typeId, className = '' }: Props) {
  const noteTypes = useNoteTypes()
  return (
    <select
      aria-label="備註類型"
      className={`max-w-[40%] flex-none cursor-pointer rounded-sm border border-line bg-white px-1.5 py-0.5 font-family-inherit text-12 text-ink outline-none focus:border-accent mobile:min-h-8 mobile:text-14 ${className}`}
      value={noteTypeOf(noteTypes, typeId)?.id ?? ''}
      onChange={(e) => store.setNoteType(target, e.target.value || undefined)}
    >
      <option value="">無類型</option>
      {noteTypes.types.map((type) => (
        <option key={type.id} value={type.id}>
          {type.name}
        </option>
      ))}
    </select>
  )
}
