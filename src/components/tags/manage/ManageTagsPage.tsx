import { useRef, useState } from 'react'
import type { ShortcutAction } from '../../../core/shortcuts'
import { tagsByType } from '../../../core/tagChoices'
import { tagsOf } from '../../../core/tags'
import { MAX_TAG_TYPE_NAME_LENGTH, tagTypesOf } from '../../../core/tagTypes'
import type { EditorStore } from '../../../store/editorStore'
import { currentFile } from '../../../store/editorStore'
import { createHistoryScope } from '../../../store/historyScope'
import { useEditorState } from '../../../store/useEditor'
import { ActionButton } from '../../page/ActionButton'
import { ConfirmDialog } from '../../page/ConfirmDialog'
import { FullPage } from '../../page/FullPage'
import { solidTagStyle } from '../solidTagStyle'
import { HistoryButtons } from './HistoryButtons'
import { InlineNameField } from './InlineNameField'
import { TagEditor } from './TagEditor'
import { typeNameMessage } from './tagNameErrors'
import { TagTypeColumn, chipClass, columnClass, columnHeaderClass } from './TagTypeColumn'
import { TypeAppearancePage } from './TypeAppearancePage'
import { useTagDrag } from './useTagDrag'

/** 「整理標籤」與「類型的外觀」有作用的快捷鍵 */
const PAGE_SHORTCUTS: readonly ShortcutAction[] = ['undo', 'redo']

/** 「整理標籤」整頁：一個類型一欄，拖曳標籤換類型，點標籤修改 */
export function ManageTagsPage({ store, onBack }: { store: EditorStore; onBack: () => void }) {
  const state = useEditorState(store)
  const file = currentFile(state)
  const [scope] = useState(() => createHistoryScope(store.getState().history))
  const [addingType, setAddingType] = useState(false)
  const [appearanceId, setAppearanceId] = useState<string | null>(null)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [preview, setPreview] = useState<string | null>(null)
  const list = useRef<HTMLDivElement>(null)
  const anchor = useRef<HTMLElement>(null)
  const { drag, start, wasDragged } = useTagDrag(list, store.setTagType)

  const tags = tagsOf(file)
  const editing = editingId ? tags[editingId] : undefined
  const deleting = deletingId ? tags[deletingId] : undefined
  const dragging = drag ? tags[drag.item] : undefined
  const appearance = appearanceId ? tagTypesOf(file)[appearanceId] : undefined
  // 退回「新增類型」後回到整理標籤；類型或標籤消失（退回、合併）時一併清除，之後恢復時不會自己打開
  if (appearanceId && !appearance) setAppearanceId(null)
  if (editingId && !editing) {
    setEditingId(null)
    setPreview(null)
  }
  const history = <HistoryButtons store={store} scope={scope} />

  return (
    <>
      <FullPage
        title="整理標籤"
        onBack={onBack}
        shortcuts={PAGE_SHORTCUTS}
        actions={
          <>
            {history}
            <ActionButton icon="plus" label="新增類型" shortLabel="類型" onClick={() => setAddingType(true)} />
          </>
        }
      >
        <div ref={list} className="min-h-0 flex-1 overflow-y-auto">
          <div className="flex flex-wrap items-start gap-4 px-6 py-5.5 mobile:flex-col mobile:gap-3 mobile:p-3">
            {tagsByType(file).map(({ type, tags: members }) => (
              <TagTypeColumn
                key={type.id}
                store={store}
                file={file}
                type={type}
                tags={preview && editing ? members.map((tag) => (tag.id === editing.id ? { ...tag, color: preview } : tag)) : members}
                draggingId={drag?.item}
                isTarget={drag?.target === type.id}
                onAppearance={() => setAppearanceId(type.id)}
                onTagDown={start}
                onTagClick={(tagId, e) => {
                  if (wasDragged()) return
                  anchor.current = e.currentTarget
                  setEditingId(tagId)
                }}
              />
            ))}
            {addingType && (
              <section aria-label="新增類型" className={`${columnClass} border-line bg-white`}>
                <div className={columnHeaderClass}>
                  <InlineNameField
                    label="新類型名稱"
                    placeholder="輸入類型名稱"
                    maxLength={MAX_TAG_TYPE_NAME_LENGTH}
                    errorOf={(name) => typeNameMessage(file, name)}
                    onDone={(name) => {
                      setAddingType(false)
                      if (name) store.addTagType(name)
                    }}
                  />
                </div>
              </section>
            )}
          </div>
        </div>
        {drag && dragging && (
          <span
            className={`${chipClass} pointer-events-none fixed z-10 -translate-1/2 -rotate-3 shadow-ghost`}
            style={{ ...solidTagStyle(dragging.color), left: drag.x, top: drag.y }}
          >
            {dragging.name}
          </span>
        )}
        {editing && (
          <TagEditor
            key={editing.id}
            store={store}
            tag={editing}
            anchor={anchor}
            onPreview={setPreview}
            onDelete={() => setDeletingId(editing.id)}
            onClose={() => {
              setPreview(null)
              setEditingId(null)
            }}
          />
        )}
        {deleting && (
          <ConfirmDialog
            title={`刪除標籤「${deleting.name}」？`}
            message="所有節點都會移除這個標籤。"
            actions={[
              {
                label: '刪除',
                danger: true,
                run: () => {
                  setDeletingId(null)
                  store.deleteTag(deleting.id)
                },
              },
            ]}
            onCancel={() => setDeletingId(null)}
          />
        )}
      </FullPage>
      {appearance && (
        <TypeAppearancePage store={store} file={file} type={appearance} shortcuts={PAGE_SHORTCUTS} history={history} onBack={() => setAppearanceId(null)} />
      )}
    </>
  )
}
