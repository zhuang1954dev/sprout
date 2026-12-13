import { useEffect, useRef, useState } from 'react'
import type { ChangeEvent, KeyboardEvent } from 'react'
import { isLightColor } from '../core/color'
import type { Tag } from '../core/model'
import { exceedsTagLimit, MAX_FILE_TAGS, MAX_NODE_TAGS, MAX_TAG_NAME_LENGTH, newTagColors, nextTagColor, nodeTags, normalizeTagName, sortedTags } from '../core/tags'
import type { EditorStore } from '../store/editorStore'
import { currentCanvas, currentFile } from '../store/editorStore'
import { useEditorState } from '../store/useEditor'
import { sortedTagTypes, typeOfTag } from '../core/tagTypes'
import { styleOptionClass } from './StylePanel'
import { ColorPicker } from './ColorPicker'
import { Icon } from './Icon'
import { showToast } from './toast'
import { usePalette } from './paletteContext'
import { SidePanel } from './SidePanel'
import { TagTypeSection } from './TagTypeSection'
import { panelButton } from './ui'
import { useCoverHeight } from './useCoverHeight'

interface Props {
  store: EditorStore
  onClose: () => void
  onCoverChange: (height: number) => void
}

const chipStyle = (tag: Tag) => ({ background: tag.color, color: isLightColor(tag.color) ? '#1a202c' : '#ffffff' })
const chipClass = 'inline-flex items-center rounded-full px-2 text-13 leading-6 mobile:leading-8'

/** 標籤面板：目前節點的標籤、加入標籤、所有標籤（改名、改顏色、類型、刪除）、類型管理 */
export function TagPanel({ store, onClose, onCoverChange }: Props) {
  const ref = useRef<HTMLElement>(null)
  const state = useEditorState(store)
  const palette = usePalette()
  const file = currentFile(state)
  const node = state.selectedId ? currentCanvas(state).nodes[state.selectedId] : undefined
  const current = node ? nodeTags(file.tags, node) : []
  const full = current.length >= MAX_NODE_TAGS
  const [input, setInput] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [menuFor, setMenuFor] = useState<string | null>(null)
  const [tab, setTab] = useState<PanelTab>('tags')

  useCoverHeight(ref, onCoverChange)

  useEffect(() => {
    const onKeyDown = (e: globalThis.KeyboardEvent) => {
      if (e.key === 'Escape' && store.getState().editingId === null && !(e.target instanceof HTMLInputElement)) onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [store, onClose])

  /** 按 Enter 或「新增」加入輸入框的名稱；名稱含空白時不加入並提示 */
  const add = () => {
    if (!node) return
    if (/\s/.test(input.trim())) {
      setError('標籤名稱不能有空白')
      return
    }
    if (!normalizeTagName(input)) return
    const file = currentFile(store.getState())
    if (exceedsTagLimit(file, input)) {
      showToast(`每個檔案最多 ${MAX_FILE_TAGS} 個標籤`)
      return
    }
    store.addTag(node.id, input, nextTagColor(file, newTagColors(palette)))
    setInput('')
  }

  const onChange = (e: ChangeEvent<HTMLInputElement>) => {
    setInput(e.target.value)
    setError(null)
  }

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.nativeEvent.isComposing) return
    if (e.key === 'Enter') {
      e.preventDefault()
      add()
    } else if (e.key === 'Escape') {
      e.preventDefault()
      setInput('')
      setError(null)
      e.currentTarget.blur()
    }
  }

  const all = sortedTags(file)
  const used = new Set(current.map((tag) => tag.id))

  return (
    <SidePanel ref={ref} title="標籤" onClose={onClose}>
      <PanelTabs tab={tab} onChange={setTab} />
      {tab === 'types' ? (
        <div className="flex flex-col gap-3 px-4 py-3">
          <TagTypeSection store={store} />
        </div>
      ) : (
      <div className="flex flex-col gap-3 px-4 py-3">
        {!node ? (
          <p className="m-0 text-12 text-subtle">請先選取節點</p>
        ) : (
          <>
            <div aria-label="節點的標籤" className="flex min-h-6 flex-wrap gap-1.5">
              {current.length === 0 && <span className="text-12 text-subtle">這個節點沒有標籤</span>}
              {current.map((tag) => (
                <span key={tag.id} className={chipClass} style={chipStyle(tag)}>
                  {tag.name}
                  <button
                    type="button"
                    aria-label={`移除「${tag.name}」`}
                    className="-mr-1 ml-0.5 flex size-5 cursor-pointer items-center justify-center rounded-full border-none bg-transparent p-0 text-inherit opacity-80 hover:opacity-100 mobile:size-7"
                    onClick={() => store.setNodeTag(node.id, tag.id, false)}
                  >
                    <Icon name="close" size={12} />
                  </button>
                </span>
              ))}
            </div>
            <div className="flex flex-col gap-1 text-12 text-muted">
              <span>{full ? `最多 ${MAX_NODE_TAGS} 個標籤` : '加入標籤（Enter 或「新增」加入）'}</span>
              <div className="flex gap-1.5">
              <input
                type="text"
                aria-label="標籤名稱"
                className="box-border min-w-0 flex-1 rounded-sm border border-line px-2 py-1.5 font-family-inherit text-14 text-ink outline-none focus:border-accent disabled:bg-surface mobile:text-16"
                value={input}
                maxLength={MAX_TAG_NAME_LENGTH}
                placeholder="例如：待辦"
                disabled={full}
                autoCapitalize="off"
                autoCorrect="off"
                spellCheck={false}
                onChange={onChange}
                onKeyDown={onKeyDown}
              />
              <button type="button" className={panelButton} disabled={full} onClick={add}>
                新增
              </button>
              </div>
              {error && <p className="m-0 text-12 text-warn-text">{error}</p>}
            </div>
          </>
        )}
        <div className="flex flex-col gap-1.5">
          <span className="text-12 text-muted">所有標籤</span>
          {all.length === 0 && <span className="text-12 text-subtle">這個檔案還沒有標籤</span>}
          {all.map((tag) => (
            <TagRow
              key={tag.id}
              tag={tag}
              store={store}
              colors={palette.dark}
              added={used.has(tag.id)}
              disabled={!node || full}
              menuOpen={menuFor === tag.id}
              onAdd={() => node && store.setNodeTag(node.id, tag.id, true)}
              onMenu={(open) => setMenuFor(open ? tag.id : null)}
            />
          ))}
        </div>
      </div>
      )}
    </SidePanel>
  )
}

type PanelTab = 'tags' | 'types'

/** 面板上方的「標籤｜類型」頁籤 */
function PanelTabs({ tab, onChange }: { tab: PanelTab; onChange: (tab: PanelTab) => void }) {
  const tabs: [PanelTab, string][] = [
    ['tags', '標籤'],
    ['types', '類型'],
  ]
  return (
    <div role="group" aria-label="標籤面板頁籤" className="mx-4 mt-3 flex rounded-lg bg-segment p-0.75">
      {tabs.map(([value, label]) => (
        <button
          key={value}
          type="button"
          aria-pressed={tab === value}
          className="h-7 flex-1 cursor-pointer rounded-md border-none bg-transparent font-family-inherit text-13 text-muted aria-pressed:bg-white aria-pressed:text-ink aria-pressed:shadow-segment mobile:h-9"
          onClick={() => onChange(value)}
        >
          {label}
        </button>
      ))}
    </div>
  )
}

interface RowProps {
  tag: Tag
  store: EditorStore
  colors: readonly string[]
  /** 已加到目前節點：淺色顯示，點了沒有反應 */
  added: boolean
  disabled: boolean
  menuOpen: boolean
  onAdd: () => void
  onMenu: (open: boolean) => void
}

type Mode = 'menu' | 'rename' | 'color' | 'type' | 'delete'

/** 所有標籤中的一列：點一下加到節點（已加入的淺色、不能點），右邊顯示類型；「⋯」改名、改顏色、類型、刪除 */
function TagRow({ tag, store, colors, added, disabled, menuOpen, onAdd, onMenu }: RowProps) {
  const file = currentFile(useEditorState(store))
  const [mode, setMode] = useState<Mode>('menu')
  const [name, setName] = useState(tag.name)
  const [error, setError] = useState<string | null>(null)
  const close = () => {
    onMenu(false)
    setMode('menu')
    setError(null)
  }

  const rename = () => {
    if (/\s/.test(name.trim())) {
      setError('標籤名稱不能有空白')
      return
    }
    if (!normalizeTagName(name)) return
    store.renameTag(tag.id, name)
    close()
  }

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          title={added ? '已加入' : '加到節點'}
          className={`${chipClass} cursor-pointer border-none font-family-inherit disabled:cursor-default ${added ? 'opacity-35' : 'disabled:opacity-50'}`}
          style={chipStyle(tag)}
          disabled={added || disabled}
          onClick={onAdd}
        >
          {tag.name}
        </button>
        <span className="text-12 text-subtle">{typeOfTag(file, tag).name}</span>
        <span className="flex-1" />
        <button
          type="button"
          aria-label={`「${tag.name}」的更多操作`}
          aria-expanded={menuOpen}
          className="flex size-8 cursor-pointer items-center justify-center rounded-md border-none bg-transparent p-0 text-icon hover:bg-hover mobile:size-10"
          onClick={() => (menuOpen ? close() : onMenu(true))}
        >
          <Icon name="more" size={16} />
        </button>
      </div>
      {menuOpen && mode === 'menu' && (
        <div role="group" aria-label={`「${tag.name}」的操作`} className="flex gap-1.5">
          <button
            type="button"
            className={panelButton}
            onClick={() => {
              setName(tag.name)
              setMode('rename')
            }}
          >
            改名
          </button>
          <button type="button" className={panelButton} onClick={() => setMode('color')}>
            改顏色
          </button>
          <button type="button" className={panelButton} onClick={() => setMode('type')}>
            類型
          </button>
          <button type="button" className={panelButton} onClick={() => setMode('delete')}>
            刪除
          </button>
        </div>
      )}
      {menuOpen && mode === 'rename' && (
        <div className="flex flex-col gap-1">
          <div className="flex gap-1.5">
            <input
              type="text"
              aria-label="新名稱"
              autoFocus
              className="box-border min-w-0 flex-1 rounded-sm border border-line px-2 py-1 font-family-inherit text-14 text-ink outline-none focus:border-accent mobile:text-16"
              value={name}
              maxLength={MAX_TAG_NAME_LENGTH}
              autoCapitalize="off"
              autoCorrect="off"
              spellCheck={false}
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
      {menuOpen && mode === 'color' && (
        <div>
          <ColorPicker
            value={tag.color}
            presets={colors}
            fallback={tag.color}
            disabled={false}
            noDefault
            onPreview={() => undefined}
            onChange={(color) => {
              if (color) store.recolorTag(tag.id, color)
            }}
          />
          <button type="button" className={panelButton} onClick={close}>
            完成
          </button>
        </div>
      )}
      {menuOpen && mode === 'type' && (
        <div className="flex flex-col gap-1">
          <div role="group" aria-label={`「${tag.name}」的類型`} className="flex flex-wrap gap-1">
            {sortedTagTypes(file).map((type) => (
              <button
                key={type.id}
                type="button"
                aria-pressed={type.id === typeOfTag(file, tag).id}
                className={styleOptionClass}
                onClick={() => store.setTagType(tag.id, type.id)}
              >
                {type.name}
              </button>
            ))}
          </div>
          <div>
            <button type="button" className={panelButton} onClick={close}>
              完成
            </button>
          </div>
        </div>
      )}
      {menuOpen && mode === 'delete' && (
        <div className="flex flex-col gap-1.5 rounded-sm bg-surface p-2">
          <p className="m-0 text-13 text-ink">刪除「{tag.name}」？所有節點都會移除這個標籤。</p>
          <div className="flex gap-1.5">
            <button
              type="button"
              className={panelButton}
              onClick={() => store.deleteTag(tag.id)}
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
