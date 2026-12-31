import type { Tag } from '../../core/model'
import type { EditorStore } from '../../store/editorStore'
import { Icon } from '../Icon'
import { tagChipStyle } from '../nodeAppearance'
import type { StyledTag } from '../nodeAppearance'
import { useEditingEscape } from '../useEditingEscape'

interface Props {
  store: EditorStore
  tags: readonly { tag: Tag; style: StyledTag['style'] }[]
  checked: readonly string[]
  onToggle: (id: string) => void
  onClose: () => void
}

/** 依標籤篩選：可以複選 */
export function SearchTagMenu({ store, tags, checked, onToggle, onClose }: Props) {
  useEditingEscape(store, onClose)
  if (tags.length === 0) return <div className="px-3 py-2 text-14 text-subtle">這個檔案沒有標籤</div>
  return tags.map(({ tag, style }) => {
    const on = checked.includes(tag.id)
    return (
      <button
        key={tag.id}
        type="button"
        role="menuitemcheckbox"
        aria-checked={on}
        className="flex min-h-9 w-full cursor-pointer items-center gap-2.5 rounded-lg border-none bg-transparent px-3 text-left hover:bg-hover mobile:min-h-11"
        onClick={() => onToggle(tag.id)}
      >
        <span className={`flex size-4 flex-none items-center justify-center rounded-xs border ${on ? 'border-accent bg-accent text-white' : 'border-faint'}`}>
          {on && <Icon name="check" size={12} />}
        </span>
        <span className="max-w-full truncate" style={tagChipStyle(tag.color, style, 'rounded')}>
          {tag.name}
        </span>
      </button>
    )
  })
}
