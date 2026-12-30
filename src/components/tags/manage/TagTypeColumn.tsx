import { useState } from 'react'
import type { MouseEvent, PointerEvent } from 'react'
import type { MindFile, Tag, TagType } from '../../../core/model'
import { exceedsTagLimit, MAX_FILE_TAGS, MAX_TAG_NAME_LENGTH } from '../../../core/tags'
import { MAX_TAG_TYPE_NAME_LENGTH } from '../../../core/tagTypes'
import type { EditorStore } from '../../../store/editorStore'
import { ActionButton } from '../../page/ActionButton'
import { showToast } from '../../toast'
import { solidTagStyle } from '../solidTagStyle'
import { InlineNameField } from './InlineNameField'
import { newTagMessage, typeNameMessage } from './tagNameErrors'
import { DROP_ATTRIBUTE } from './useTagDrag'

export const columnClass = 'box-border w-62.5 rounded-xl border pb-2.5 mobile:w-full'
export const columnHeaderClass = 'box-border flex min-h-12 items-start gap-1.5 py-1.5 pr-2 pl-1.5'
export const chipClass =
  'box-border flex h-7 max-w-full items-center rounded-full border px-2.75 font-family-inherit text-13 mobile:h-9 mobile:px-3.5 mobile:text-14'

interface Props {
  store: EditorStore
  file: MindFile
  type: TagType
  tags: readonly Tag[]
  /** 拖曳中的標籤 */
  draggingId: string | undefined
  isTarget: boolean
  onAppearance: () => void
  onTagDown: (tagId: string, e: PointerEvent) => void
  onTagClick: (tagId: string, e: MouseEvent<HTMLButtonElement>) => void
}

/** 「整理標籤」的一欄：類型名稱、外觀與這個類型的標籤 */
export function TagTypeColumn({ store, file, type, tags, draggingId, isTarget, onAppearance, onTagDown, onTagClick }: Props) {
  const [renaming, setRenaming] = useState(false)
  return (
    <section
      aria-label={type.name}
      {...{ [DROP_ATTRIBUTE]: type.id }}
      className={`${columnClass} ${isTarget ? 'border-transparent bg-accent-soft outline-2 outline-accent outline-dashed' : 'border-line bg-white'}`}
    >
      <div className={columnHeaderClass}>
        {renaming ? (
          <InlineNameField
            label="類型名稱"
            name={type.name}
            maxLength={MAX_TAG_TYPE_NAME_LENGTH}
            errorOf={(name) => typeNameMessage(file, name, type.id)}
            onDone={(name) => {
              setRenaming(false)
              if (name) store.renameTagType(type.id, name)
            }}
          />
        ) : (
          <h2 className="m-0 flex min-w-0 flex-1 text-14">
            <button
              type="button"
              title="改名"
              className="h-9 max-w-full cursor-text truncate rounded-lg border-none bg-transparent px-2 font-family-inherit text-14 font-semibold text-ink hover:bg-hover mobile:h-10 mobile:text-15"
              onClick={() => setRenaming(true)}
            >
              {type.name}
            </button>
          </h2>
        )}
        <ActionButton icon="palette" label="外觀" title={`${type.name}的外觀`} onClick={onAppearance} />
      </div>
      <div className="flex flex-col items-start gap-2 px-3.5 pt-0.5 pb-2 empty:hidden mobile:flex-row mobile:flex-wrap">
        {tags.map((tag) => (
          <button
            key={tag.id}
            type="button"
            className={`${chipClass} cursor-pointer touch-manipulation select-none [-webkit-touch-callout:none] ${draggingId === tag.id ? 'opacity-40' : ''}`}
            style={solidTagStyle(tag.color)}
            onPointerDown={(e) => onTagDown(tag.id, e)}
            onContextMenu={(e) => e.preventDefault()}
            onClick={(e) => onTagClick(tag.id, e)}
          >
            <span className="truncate">{tag.name}</span>
          </button>
        ))}
      </div>
      <AddTag store={store} file={file} typeId={type.id} />
    </section>
  )
}

/** 「＋ 新增標籤」：按下後在原位輸入，按 Enter 加入後可以接著輸入下一個 */
function AddTag({ store, file, typeId }: { store: EditorStore; file: MindFile; typeId: string }) {
  /** 輸入中時為第幾次輸入，加入後換成空白的輸入框 */
  const [entry, setEntry] = useState<number | null>(null)
  if (entry === null) {
    return (
      <button
        type="button"
        className="mx-1.5 h-8 cursor-pointer rounded-lg border-none bg-transparent px-2 font-family-inherit text-14 text-subtle hover:bg-hover mobile:h-10"
        onClick={() => setEntry(0)}
      >
        ＋ 新增標籤
      </button>
    )
  }
  return (
    <div className="px-3.5 py-1">
      <InlineNameField
        key={entry}
        label="新標籤名稱"
        placeholder="輸入標籤名稱"
        maxLength={MAX_TAG_NAME_LENGTH}
        errorOf={(name) => newTagMessage(file, name)}
        onDone={(name, entered) => {
          setEntry(name && entered ? entry + 1 : null)
          if (!name) return
          if (exceedsTagLimit(file, name)) showToast(`每個檔案最多 ${MAX_FILE_TAGS} 個標籤`)
          else store.createTag(name, typeId)
        }}
      />
    </div>
  )
}
