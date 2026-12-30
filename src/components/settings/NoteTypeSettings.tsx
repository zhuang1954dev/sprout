import { Fragment, useState } from 'react'
import type { NodeStyle } from '../../core/model'
import type { NoteType, NoteTypeNameError } from '../../core/noteTypes'
import { MAX_NOTE_TYPE_NAME_LENGTH } from '../../core/noteTypes'
import { NOTE_STYLE_FALLBACKS, noteBoxClass, noteBoxStyle } from '../nodeAppearance'
import { NodeStyleRows } from '../style/NodeStyleRows'
import { StyleGroupList } from '../style/StyleGroupList'
import { useNoteTypes, useNoteTypeStore } from '../noteTypeContext'
import { showToast } from '../toast'
import { ConfirmDialog } from '../page/ConfirmDialog'
import { useOverlay } from '../page/overlays'
import { settingButton, SettingRow, SettingsCard } from './fields'

const NAME_ERROR_TEXT: Record<NoteTypeNameError, string> = {
  invalid: `類型名稱不能空白，最多 ${MAX_NOTE_TYPE_NAME_LENGTH} 個字`,
  duplicate: '已有同名的類型',
}

const newNameInput =
  'box-border w-full min-w-0 border-none bg-transparent p-0 font-family-inherit text-14 text-ink outline-none placeholder:text-subtle mobile:min-h-10 mobile:text-16'
const nameInput =
  'box-border w-full min-w-0 rounded-lg border border-accent px-2 py-1 font-family-inherit text-14 text-ink outline-none mobile:min-h-10 mobile:text-16'

type Action =
  | { kind: 'rename'; id: string; name: string }
  | { kind: 'delete'; id: string }
  /** 編輯類型的預設樣式；id 為 null 時為無類型 */
  | { kind: 'style'; id: string | null }
  | null

/** 類型預設樣式的預覽與欄位 */
function TypeStyleEditor({ id, name, style }: { id: string | null; name: string; style: NodeStyle }) {
  const store = useNoteTypeStore()
  return (
    <div className="flex flex-col bg-surface py-2">
      <div className="mb-1 flex justify-center py-2">
        <div aria-label={`「${name}」樣式預覽`} className={noteBoxClass(style)} style={noteBoxStyle(style)}>
          {`${name}的備註`}
        </div>
      </div>
      <StyleGroupList>
        {(items) => (
          <NodeStyleRows
            id={id ?? 'untyped'}
            style={style}
            inherit
            fallbacks={NOTE_STYLE_FALLBACKS}
            items={items}
            onPreview={(patch) => store.previewStyle(id, patch)}
            onChange={(patch) => store.setStyle(id, patch)}
          />
        )}
      </StyleGroupList>
    </div>
  )
}

/** 「樣式」按鈕：展開或收起樣式欄位 */
function StyleToggle({ name, open, onClick }: { name: string; open: boolean; onClick: () => void }) {
  return (
    <button type="button" aria-expanded={open} aria-label={`「${name}」樣式`} className={settingButton} onClick={onClick}>
      樣式
    </button>
  )
}

/** 設定頁的「備註類型」段：修改立即生效 */
export function NoteTypeSettings() {
  const store = useNoteTypeStore()
  const settings = useNoteTypes()
  const [action, setAction] = useState<Action>(null)
  const [newName, setNewName] = useState('')

  // 改名與展開的樣式：按 Esc 先收起，再按一次才離開設定；刪除的確認視窗自己處理
  useOverlay({ close: () => setAction(null) }, action !== null && action.kind !== 'delete')

  const report = (error: NoteTypeNameError | null) => {
    if (error) showToast(NAME_ERROR_TEXT[error])
    return error === null
  }

  const add = () => {
    if (report(store.add(newName))) setNewName('')
  }

  const rename = (id: string, name: string) => {
    if (report(store.rename(id, name))) setAction(null)
  }

  const styleOpen = (id: string | null) => action?.kind === 'style' && action.id === id
  const toggleStyle = (id: string | null) => setAction(styleOpen(id) ? null : { kind: 'style', id })

  const row = (type: NoteType) => {
    if (action?.id === type.id && action.kind === 'rename') {
      return (
        <SettingRow
          key={type.id}
          label={
            <input
              type="text"
              aria-label="新名稱"
              autoFocus
              className={nameInput}
              value={action.name}
              maxLength={MAX_NOTE_TYPE_NAME_LENGTH}
              onChange={(e) => setAction({ ...action, name: e.target.value })}
              onKeyDown={(e) => {
                if (e.nativeEvent.isComposing || e.key !== 'Enter') return
                e.preventDefault()
                rename(type.id, action.name)
              }}
            />
          }
        >
          <button type="button" className={settingButton} onClick={() => rename(type.id, action.name)}>
            確定
          </button>
          <button type="button" className={settingButton} onClick={() => setAction(null)}>
            取消
          </button>
        </SettingRow>
      )
    }
    return (
      <Fragment key={type.id}>
        <SettingRow label={type.name} className="gap-2!">
          <StyleToggle name={type.name} open={styleOpen(type.id)} onClick={() => toggleStyle(type.id)} />
          <button type="button" className={settingButton} onClick={() => setAction({ kind: 'rename', id: type.id, name: type.name })}>
            改名
          </button>
          <button type="button" className={settingButton} onClick={() => setAction({ kind: 'delete', id: type.id })}>
            刪除
          </button>
        </SettingRow>
        {styleOpen(type.id) && <TypeStyleEditor id={type.id} name={type.name} style={type.style} />}
      </Fragment>
    )
  }

  const deleting = action?.kind === 'delete' ? settings.types.find((type) => type.id === action.id) : undefined

  return (
    <>
      <SettingsCard heading="備註類型">
        <SettingRow
          label={
            <>
              無類型<span className="text-subtle">（固定）</span>
            </>
          }
        >
          <StyleToggle name="無類型" open={styleOpen(null)} onClick={() => toggleStyle(null)} />
        </SettingRow>
        {styleOpen(null) && <TypeStyleEditor id={null} name="無類型" style={settings.untyped.style} />}
        {settings.types.map(row)}
        <SettingRow
          label={
            <input
              type="text"
              aria-label="新類型名稱"
              placeholder="輸入名稱"
              className={newNameInput}
              value={newName}
              maxLength={MAX_NOTE_TYPE_NAME_LENGTH}
              onChange={(e) => setNewName(e.target.value)}
              onKeyDown={(e) => {
                if (e.nativeEvent.isComposing || e.key !== 'Enter') return
                e.preventDefault()
                add()
              }}
            />
          }
        >
          <button type="button" className={settingButton} onClick={add}>
            新增
          </button>
        </SettingRow>
      </SettingsCard>
      {deleting && (
        <ConfirmDialog
          title={`刪除「${deleting.name}」？`}
          message="這個類型的備註會改為無類型。"
          actions={[
            {
              label: '刪除',
              danger: true,
              run: () => {
                store.remove(deleting.id)
                setAction(null)
              },
            },
          ]}
          onCancel={() => setAction(null)}
        />
      )}
    </>
  )
}
