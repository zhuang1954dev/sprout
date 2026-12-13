import { useState } from 'react'
import type { ReactNode } from 'react'
import type { BorderStyle, BorderWidth, TagAlign, TagPlacement, TagShape, TagType, TagTypeStyle } from '../core/model'
import { FONT_SIZES } from '../core/nodeStyle'
import { defaultTagTypeId, findTagTypeByName, MAX_TAG_TYPE_NAME_LENGTH, normalizeTagTypeName, sortedTagTypes } from '../core/tagTypes'
import type { EditorStore } from '../store/editorStore'
import { currentFile } from '../store/editorStore'
import { useEditorState } from '../store/useEditor'
import { Icon } from './Icon'
import { styleOptionClass } from './StylePanel'
import { panelButton } from './ui'

const PLACEMENTS: [TagPlacement, string][] = [
  ['inside-top', '節點內上方'],
  ['inside-bottom', '節點內下方'],
  ['inside-left', '節點內左邊'],
  ['inside-right', '節點內右邊'],
  ['outside-top', '節點外上方'],
  ['outside-bottom', '節點外下方'],
  ['outside-left', '節點外左邊'],
  ['outside-right', '節點外右邊'],
  ['border-top', '上框線'],
  ['border-bottom', '下框線'],
]
const SHAPES: [TagShape, string][] = [
  ['node', '跟節點相同'],
  ['rounded', '圓角'],
  ['rect', '直角'],
  ['ellipse', '橢圓'],
  ['underline', '底線'],
]
const BORDER_WIDTHS: [BorderWidth, string][] = [
  [0, '無'],
  [1, '1px'],
  [2, '2px'],
  [3, '3px'],
]
const BORDER_STYLES: [BorderStyle, string][] = [
  ['solid', '實線'],
  ['dashed', '虛線'],
  ['dotted', '點線'],
]

/** 對齊的文字：上下方為靠左、置中、靠右；左右邊為靠上、置中、靠下 */
function alignOptions(placement: TagPlacement): [TagAlign, string][] {
  const column = placement.endsWith('left') || placement.endsWith('right')
  return [
    ['start', column ? '靠上' : '靠左'],
    ['center', '置中'],
    ['end', column ? '靠下' : '靠右'],
  ]
}

const inputClass =
  'box-border min-w-0 flex-1 rounded-sm border border-line px-2 py-1 font-family-inherit text-14 text-ink outline-none focus:border-accent mobile:text-16'

/** 類型名稱的錯誤訊息；沒有錯誤時為 null */
function nameError(name: string, duplicate: boolean): string | null {
  if (!normalizeTagTypeName(name)) return '類型名稱不能空白'
  return duplicate ? '類型名稱已存在' : null
}

/** 標籤面板底部的「類型」區：新增、改名、刪除類型，設定樣式，指定預設 */
export function TagTypeSection({ store }: { store: EditorStore }) {
  const state = useEditorState(store)
  const file = currentFile(state)
  const types = sortedTagTypes(file)
  const defaultId = defaultTagTypeId(file)
  const [name, setName] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [menuFor, setMenuFor] = useState<string | null>(null)

  const add = () => {
    const message = nameError(name, findTagTypeByName(file, name) !== undefined)
    if (message) {
      setError(message)
      return
    }
    store.addTagType(name)
    setName('')
  }

  return (
    <div className="flex flex-col gap-1.5 border-t border-line pt-3">
      <span className="text-12 text-muted">類型</span>
      {types.map((type) => (
        <TypeRow
          key={type.id}
          type={type}
          store={store}
          isDefault={type.id === defaultId}
          menuOpen={menuFor === type.id}
          onMenu={(open) => setMenuFor(open ? type.id : null)}
        />
      ))}
      <div className="flex flex-col gap-1">
        <div className="flex gap-1.5">
          <input
            type="text"
            aria-label="新類型名稱"
            className={inputClass}
            value={name}
            maxLength={MAX_TAG_TYPE_NAME_LENGTH}
            placeholder="新增類型，例如：狀態"
            onChange={(e) => {
              setName(e.target.value)
              setError(null)
            }}
            onKeyDown={(e) => {
              if (e.nativeEvent.isComposing) return
              if (e.key === 'Enter') {
                e.preventDefault()
                add()
              }
            }}
          />
          <button type="button" className={panelButton} onClick={add}>
            新增
          </button>
        </div>
        {error && <p className="m-0 text-12 text-warn-text">{error}</p>}
      </div>
    </div>
  )
}

interface RowProps {
  type: TagType
  store: EditorStore
  isDefault: boolean
  menuOpen: boolean
  onMenu: (open: boolean) => void
}

type Mode = 'menu' | 'rename' | 'style' | 'delete'

function TypeRow({ type, store, isDefault, menuOpen, onMenu }: RowProps) {
  const [mode, setMode] = useState<Mode>('menu')
  const [name, setName] = useState(type.name)
  const [error, setError] = useState<string | null>(null)
  const close = () => {
    onMenu(false)
    setMode('menu')
    setError(null)
  }

  const rename = () => {
    const other = findTagTypeByName(currentFile(store.getState()), name)
    const message = nameError(name, other !== undefined && other.id !== type.id)
    if (message) {
      setError(message)
      return
    }
    store.renameTagType(type.id, name)
    close()
  }

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center gap-1.5">
        <span className="text-14 text-ink">{type.name}</span>
        {isDefault && <span className="rounded-sm bg-surface px-1.5 text-12 leading-5 text-muted">預設</span>}
        <span className="flex-1" />
        <button
          type="button"
          aria-label={`類型「${type.name}」的更多操作`}
          aria-expanded={menuOpen}
          className="flex size-8 cursor-pointer items-center justify-center rounded-md border-none bg-transparent p-0 text-icon hover:bg-hover mobile:size-10"
          onClick={() => (menuOpen ? close() : onMenu(true))}
        >
          <Icon name="more" size={16} />
        </button>
      </div>
      {menuOpen && mode === 'menu' && (
        <div role="group" aria-label={`類型「${type.name}」的操作`} className="flex flex-wrap gap-1.5">
          <button
            type="button"
            className={panelButton}
            onClick={() => {
              setName(type.name)
              setMode('rename')
            }}
          >
            改名
          </button>
          <button type="button" className={panelButton} onClick={() => setMode('style')}>
            樣式
          </button>
          <button type="button" className={panelButton} disabled={isDefault} onClick={() => store.setDefaultTagType(type.id)}>
            設為預設
          </button>
          <button type="button" className={panelButton} disabled={isDefault} onClick={() => setMode('delete')}>
            刪除
          </button>
        </div>
      )}
      {menuOpen && mode === 'rename' && (
        <div className="flex flex-col gap-1">
          <div className="flex gap-1.5">
            <input
              type="text"
              aria-label="類型新名稱"
              autoFocus
              className={inputClass}
              value={name}
              maxLength={MAX_TAG_TYPE_NAME_LENGTH}
              onChange={(e) => {
                setName(e.target.value)
                setError(null)
              }}
              onKeyDown={(e) => {
                if (e.nativeEvent.isComposing) return
                if (e.key === 'Enter') {
                  e.preventDefault()
                  rename()
                } else if (e.key === 'Escape') {
                  e.preventDefault()
                  close()
                }
              }}
            />
            <button type="button" className={panelButton} onClick={rename}>
              確定
            </button>
            <button type="button" className={panelButton} onClick={close}>
              取消
            </button>
          </div>
          {error && <p className="m-0 text-12 text-warn-text">{error}</p>}
        </div>
      )}
      {menuOpen && mode === 'style' && (
        <div className="flex flex-col gap-1">
          <TypeStyleFields style={type.style} onChange={(patch) => store.setTagTypeStyle(type.id, patch)} />
          <div>
            <button type="button" className={panelButton} onClick={close}>
              完成
            </button>
          </div>
        </div>
      )}
      {menuOpen && mode === 'delete' && (
        <div className="flex flex-col gap-1.5 rounded-sm bg-surface p-2">
          <p className="m-0 text-13 text-ink">刪除類型「{type.name}」？屬於它的標籤會改成預設類型。</p>
          <div className="flex gap-1.5">
            <button
              type="button"
              className={panelButton}
              onClick={() => {
                store.deleteTagType(type.id)
                close()
              }}
            >
              刪除
            </button>
            <button type="button" className={panelButton} onClick={close}>
              取消
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

/** 類型樣式：位置、對齊、形狀、框線、填色、字級 */
function TypeStyleFields({ style, onChange }: { style: TagTypeStyle; onChange: (patch: Partial<TagTypeStyle>) => void }) {
  const option = (key: string, label: string, active: boolean, patch: Partial<TagTypeStyle>) => (
    <button key={key} type="button" aria-pressed={active} className={styleOptionClass} onClick={() => onChange(patch)}>
      {label}
    </button>
  )
  const row = (title: string, options: ReactNode[]) => (
    <>
      <div className="text-12 text-muted">{title}</div>
      <div className="mb-1 flex flex-wrap items-center gap-1">{options}</div>
    </>
  )
  return (
    <>
      {row('位置', PLACEMENTS.map(([value, label]) => option(`placement-${value}`, label, style.placement === value, { placement: value })))}
      {row('對齊', alignOptions(style.placement).map(([value, label]) => option(`align-${value}`, label, style.align === value, { align: value })))}
      {row('形狀', SHAPES.map(([value, label]) => option(`shape-${value}`, label, style.shape === value, { shape: value })))}
      {row('框線粗細', BORDER_WIDTHS.map(([value, label]) => option(`border-width-${value}`, label, style.borderWidth === value, { borderWidth: value })))}
      {row('框線線型', BORDER_STYLES.map(([value, label]) => option(`border-style-${value}`, label, style.borderStyle === value, { borderStyle: value })))}
      {row('填色', [
        option('fill-on', '標籤顏色當底色', style.fill, { fill: true }),
        option('fill-off', '只用標籤顏色畫框與字', !style.fill, { fill: false }),
      ])}
      {row('字級', FONT_SIZES.map((size) => option(`size-${size}`, String(size), style.fontSize === size, { fontSize: size })))}
    </>
  )
}
