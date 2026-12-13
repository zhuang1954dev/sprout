import { useEffect, useState } from 'react'
import type { NodeStyle } from '../core/model'
import type { NoteType, NoteTypeNameError } from '../core/noteTypes'
import { MAX_NOTE_TYPE_NAME_LENGTH } from '../core/noteTypes'
import { NOTE_STYLE_FALLBACKS, noteBoxClass, noteBoxStyle } from './nodeAppearance'
import { StyleFields, styleOptionClass } from './StylePanel'
import { useNoteTypes, useNoteTypeStore } from './noteTypeContext'
import { showToast } from './toast'
import { isTextInput } from './useShortcuts'
import { panelButton } from './ui'

const NAME_ERROR_TEXT: Record<NoteTypeNameError, string> = {
  invalid: `類型名稱不能空白，最多 ${MAX_NOTE_TYPE_NAME_LENGTH} 個字`,
  duplicate: '已有同名的類型',
}

const nameInput =
  'box-border min-w-0 flex-1 rounded-sm border border-line px-2 py-1 font-family-inherit text-14 text-ink outline-none focus:border-accent mobile:text-16'

/** 預設展開的開關 */
function ExpandSwitch({ label, checked, onChange }: { label: string; checked: boolean; onChange: (checked: boolean) => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={`「${label}」預設展開`}
      title="預設展開"
      className="relative h-5 w-9 flex-none cursor-pointer rounded-full border-none bg-line p-0 after:absolute after:top-0.5 after:left-0.5 after:size-4 after:rounded-full after:bg-white after:shadow-segment after:transition-transform after:duration-(--motion-duration) after:delay-(--motion-delay) aria-checked:bg-accent aria-checked:after:translate-x-4"
      onClick={() => onChange(!checked)}
    />
  )
}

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
    <div className="mt-1.5 flex flex-col gap-1 rounded-sm bg-surface p-2">
      <div className="mb-1 flex justify-center py-2">
        <div aria-label={`「${name}」樣式預覽`} className={noteBoxClass(style)} style={noteBoxStyle(style)}>
          {`${name}的備註`}
        </div>
      </div>
      <StyleFields
        id={id ?? 'untyped'}
        style={style}
        inherit
        fallbacks={NOTE_STYLE_FALLBACKS}
        optionClass={styleOptionClass}
        onPreview={(patch) => store.previewStyle(id, patch)}
        onChange={(patch) => store.setStyle(id, patch)}
      />
    </div>
  )
}

/** 「樣式」按鈕：展開或收起樣式欄位 */
function StyleToggle({ name, open, onClick }: { name: string; open: boolean; onClick: () => void }) {
  return (
    <button type="button" aria-expanded={open} aria-label={`「${name}」樣式`} className={panelButton} onClick={onClick}>
      樣式
    </button>
  )
}

/** 設定視窗的「備註類型」頁籤：修改立即生效 */
export function NoteTypeSettings({ onClose }: { onClose: () => void }) {
  const store = useNoteTypeStore()
  const settings = useNoteTypes()
  const [action, setAction] = useState<Action>(null)
  const [newName, setNewName] = useState('')

  useEffect(() => {
    // 視窗開著時，按鍵不觸發畫布的快捷鍵；改名或確認刪除時 Esc 只取消該操作
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.isComposing) return
      // 輸入框的按鍵（例如 Enter 送出）交給輸入框處理；畫布的快捷鍵本來就不處理輸入框中的按鍵
      if (!isTextInput(e.target) || e.key === 'Escape') e.stopImmediatePropagation()
      if (e.key !== 'Escape') return
      if (action) setAction(null)
      else onClose()
    }
    window.addEventListener('keydown', onKeyDown, true)
    return () => window.removeEventListener('keydown', onKeyDown, true)
  }, [action, onClose])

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
        <div key={type.id} className="flex min-h-11 items-center gap-1.5 border-t border-t-divider py-1.5 mobile:min-h-12">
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
          <button type="button" className={panelButton} onClick={() => rename(type.id, action.name)}>
            確定
          </button>
          <button type="button" className={panelButton} onClick={() => setAction(null)}>
            取消
          </button>
        </div>
      )
    }
    return (
      <div key={type.id} className="border-t border-t-divider py-1.5">
        <div className="flex min-h-8 items-center gap-1.5 mobile:min-h-10">
          <span className="min-w-0 flex-1 truncate text-14">{type.name}</span>
          <ExpandSwitch label={type.name} checked={type.expanded} onChange={(checked) => store.setExpanded(type.id, checked)} />
          <StyleToggle name={type.name} open={styleOpen(type.id)} onClick={() => toggleStyle(type.id)} />
          <button type="button" className={panelButton} onClick={() => setAction({ kind: 'rename', id: type.id, name: type.name })}>
            改名
          </button>
          <button type="button" className={panelButton} onClick={() => setAction({ kind: 'delete', id: type.id })}>
            刪除
          </button>
        </div>
        {styleOpen(type.id) && <TypeStyleEditor id={type.id} name={type.name} style={type.style} />}
        {action?.id === type.id && action.kind === 'delete' && (
          <div className="mt-1.5 flex flex-col gap-1.5 rounded-sm bg-surface p-2">
            <p className="m-0 text-13 text-ink">刪除「{type.name}」？這個類型的備註會改為無類型。</p>
            <div className="flex gap-1.5">
              <button
                type="button"
                className={panelButton}
                onClick={() => {
                  store.remove(type.id)
                  setAction(null)
                }}
              >
                刪除
              </button>
              <button type="button" className={panelButton} onClick={() => setAction(null)}>
                取消
              </button>
            </div>
          </div>
        )}
      </div>
    )
  }

  return (
    <>
      <div className="min-h-0 flex-1 overflow-y-auto px-3.5 pb-2">
        <div className="mt-3 mb-1 flex items-center text-12 font-semibold text-subtle">
          <span className="flex-1">類型</span>
          <span>預設展開</span>
        </div>
        <div className="border-t border-t-divider py-1.5">
          <div className="flex min-h-8 items-center gap-1.5 mobile:min-h-10">
            <span className="min-w-0 flex-1 truncate text-14">
              無類型<span className="ml-1 text-12 text-faint">（固定）</span>
            </span>
            <ExpandSwitch label="無類型" checked={settings.untyped.expanded} onChange={(checked) => store.setExpanded(null, checked)} />
            <StyleToggle name="無類型" open={styleOpen(null)} onClick={() => toggleStyle(null)} />
          </div>
          {styleOpen(null) && <TypeStyleEditor id={null} name="無類型" style={settings.untyped.style} />}
        </div>
        {settings.types.map(row)}
        <div className="flex gap-1.5 border-t border-t-divider pt-2.5">
          <input
            type="text"
            aria-label="新類型名稱"
            placeholder="新類型名稱"
            className={nameInput}
            value={newName}
            maxLength={MAX_NOTE_TYPE_NAME_LENGTH}
            onChange={(e) => setNewName(e.target.value)}
            onKeyDown={(e) => {
              if (e.nativeEvent.isComposing || e.key !== 'Enter') return
              e.preventDefault()
              add()
            }}
          />
          <button type="button" className={panelButton} onClick={add}>
            新增
          </button>
        </div>
        <p className="mt-2 mb-0 text-12 text-muted">開啟「預設展開」的類型，備註直接顯示在畫布上；「樣式」是這個類型備註框的預設樣式。刪除類型後，這個類型的備註改為無類型。</p>
      </div>
      <div className="flex justify-end gap-1.5 border-t border-t-line-soft px-3.5 py-2.5">
        <button
          type="button"
          className="cursor-pointer rounded-sm border border-accent bg-accent px-3.5 py-1 font-inherit text-13 text-white mobile:min-h-10"
          onClick={onClose}
        >
          完成
        </button>
      </div>
    </>
  )
}
