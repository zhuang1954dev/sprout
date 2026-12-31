import { useEffect, useRef } from 'react'
import type { CSSProperties, Dispatch, KeyboardEvent as ReactKeyboardEvent, MouseEvent as ReactMouseEvent, Ref, SetStateAction } from 'react'
import type { SearchHit } from '../../core/search'
import { isSearchActive } from '../../core/search'
import { comboFromEvent, matchAction } from '../../core/shortcuts'
import type { EditorStore } from '../../store/editorStore'
import { isMobile } from '../mobile'
import type { StyledTag } from '../nodeAppearance'
import { ActionButton } from '../page/ActionButton'
import { Icon } from '../Icon'
import { useShortcutKeys, withKey } from '../shortcutKeys'
import { useEditingEscape } from '../useEditingEscape'
import type { LinkPickControls } from './LinkPick'
import { LinkCurrent, LinkForm } from './LinkPick'
import { SearchResults } from './SearchResults'
import type { SearchRow } from './searchRows'
import { SearchTagMenu } from './SearchTagMenu'
import type { SearchState } from './searchState'
import { withQuery } from './searchState'

interface Props {
  store: EditorStore
  search: SearchState
  onSearchChange: Dispatch<SetStateAction<SearchState>>
  rows: readonly SearchRow[]
  /** 清單中目前的那一列 */
  activeRow: string | null
  /** 符合的節點與關聯線總數，與目前是第幾個（從 0 起算） */
  count: number
  index: number
  tags: readonly StyledTag[]
  /** 電腦放不下輸入框：沒有使用時縮成「搜尋」按鈕 */
  compact: boolean
  /** 縮成的按鈕只有圖示 */
  iconOnly?: boolean
  onVisit: (hit: SearchHit) => void
  /** 收合時換到上一個、下一個 */
  onStep: (offset: 1 | -1) => void
  onClose: () => void
  /** 編輯中的「連結節點」：選節點或畫布後加入到編輯區 */
  link?: LinkPickControls
  /** 清單或標籤選單，用來量蓋住畫布的高度 */
  listRef: Ref<HTMLDivElement>
  className: string
  style?: CSSProperties
}

const panel = 'absolute bottom-full z-1 mb-2 box-border max-h-[calc(var(--app-height,100vh)*0.5)] cursor-default touch-auto overscroll-contain rounded-xl border border-line bg-white shadow-panel'
const scrolling = 'overflow-y-auto p-2'

/** 下方的輸入框：找節點、關聯線、檔案，或執行動作；清單往上展開 */
export function SearchBox(props: Props) {
  const { store, search, onSearchChange, rows, activeRow, count, index, tags, compact, iconOnly, onVisit, onStep, onClose, link, listRef, className, style } = props
  const { open, query, expanded, tagMenu, focusRequest } = search
  const shortcuts = useShortcutKeys()
  const inputRef = useRef<HTMLInputElement>(null)
  const active = isSearchActive(query)
  const checked = query.tagIds.filter((id) => tags.some(({ tag }) => tag.id === id)).length
  const update = (patch: Partial<SearchState>) => onSearchChange((prev) => ({ ...prev, ...patch }))

  // 手機編輯中按「連結節點」時輸入框才出現，出現後就取得游標
  const focusedRequest = useRef(link ? 0 : focusRequest)
  useEffect(() => {
    if (focusedRequest.current === focusRequest) return
    focusedRequest.current = focusRequest
    inputRef.current?.focus()
    inputRef.current?.select()
  }, [focusRequest])

  /** 手機收起虛擬鍵盤 */
  const hideKeyboard = () => {
    if (isMobile()) inputRef.current?.blur()
  }
  const close = () => {
    inputRef.current?.blur()
    onClose()
  }

  const pick = (row: SearchRow) => {
    if (row.disabled) return
    hideKeyboard()
    update({ activeRow: row.id })
    if (row.hit) onVisit(row.hit)
    if (row.hit || row.target) return
    // 執行動作後收合清單，露出畫布上的結果
    update({ expanded: false })
    row.run?.()
  }

  const moveActive = (offset: 1 | -1) => {
    const list = rows.filter((row) => !row.disabled)
    if (list.length === 0) return
    const next = list[(list.findIndex((row) => row.id === activeRow) + offset + list.length) % list.length]
    if (next.hit) onVisit(next.hit)
    else update({ activeRow: next.id })
  }

  const onKeyDown = (e: ReactKeyboardEvent<HTMLInputElement>) => {
    if (e.nativeEvent.isComposing) return
    const action = matchAction(shortcuts, 'node', comboFromEvent(e.nativeEvent))
    if (action === 'search') {
      e.preventDefault()
      inputRef.current?.select()
    } else if (action === 'tagFilter') {
      e.preventDefault()
      update({ tagMenu: true })
    } else if (e.key === 'Enter') {
      e.preventDefault()
      if (isMobile()) {
        hideKeyboard()
      } else if (tagMenu || !active) {
        return
      } else if (expanded) {
        const row = rows.find((item) => item.id === activeRow)
        if (link) link.onSubmit?.()
        else if (row) pick(row)
      } else {
        onStep(e.shiftKey ? -1 : 1)
      }
    } else if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && active && expanded && !tagMenu) {
      e.preventDefault()
      moveActive(e.key === 'ArrowDown' ? 1 : -1)
    }
  }

  const step = (offset: 1 | -1) => () => {
    hideKeyboard()
    onStep(offset)
  }
  const toggleList = () => {
    if (expanded) hideKeyboard()
    update({ expanded: !expanded, tagMenu: false })
  }
  const toggleTag = (id: string) => {
    const tagIds = query.tagIds.includes(id) ? query.tagIds.filter((t) => t !== id) : [...query.tagIds, id]
    onSearchChange((prev) => withQuery(prev, { ...prev.query, tagIds }))
  }
  /** 按鈕不搶走游標，手機的鍵盤維持原狀 */
  const keepFocus = (e: ReactMouseEvent) => {
    if (!(e.target instanceof HTMLInputElement)) e.preventDefault()
  }

  if (compact && !open)
    return (
      <div className={`${className} rounded-xl border border-line bg-white p-1 shadow-panel`} style={style} onMouseDown={keepFocus}>
        <ActionButton
          icon="search"
          label="搜尋"
          title={withKey('搜尋', shortcuts, 'search')}
          layout={iconOnly ? 'icon' : 'row'}
          onClick={() => onSearchChange((prev) => ({ ...prev, open: true, focusRequest: prev.focusRequest + 1 }))}
        />
      </div>
    )

  return (
    <div className={className} style={style} onMouseDown={keepFocus}>
      {open && <SearchEscape store={store} onClose={close} />}
      {open && tagMenu ? (
        <div ref={listRef} data-panel="search" className={`${panel} ${scrolling} right-0 w-55 mobile:left-0 mobile:w-auto`} role="menu" aria-label="標籤">
          <SearchTagMenu store={store} tags={tags} checked={query.tagIds} onToggle={toggleTag} onClose={() => update({ tagMenu: false })} />
        </div>
      ) : (
        open &&
        (active || link?.current) &&
        expanded && (
          <div ref={listRef} data-panel="search" className={`${panel} inset-x-0 flex flex-col overflow-hidden`} aria-label="搜尋結果">
            {link?.current && <LinkCurrent current={link.current} onRemove={link.onRemove} />}
            {active && (
              <div className={`min-h-0 flex-1 border-t border-t-line first:border-t-0 ${scrolling}`} onTouchMove={hideKeyboard}>
                <SearchResults rows={rows} activeId={activeRow} onPick={pick} />
              </div>
            )}
            {link && <LinkForm {...link} />}
          </div>
        )
      )}
      <div
        role="search"
        className="box-border flex items-center gap-0.5 rounded-xl border border-line bg-white p-1 text-14 text-ink shadow-panel mobile:h-13"
        title={open ? undefined : withKey('搜尋', shortcuts, 'search')}
      >
        <span className="flex flex-none pl-2.75 text-icon" onClick={() => inputRef.current?.focus()}>
          <Icon name="search" size={18} />
        </span>
        <input
          ref={inputRef}
          type="text"
          aria-label="搜尋"
          placeholder={link ? '搜尋節點或畫布' : isMobile() ? '搜尋，或輸入動作' : '搜尋節點、檔案，或輸入動作'}
          enterKeyHint="search"
          autoComplete="off"
          className="h-9 min-w-0 flex-1 border-none bg-transparent px-2 font-family-inherit text-14 text-ink outline-none placeholder:text-subtle mobile:h-11 mobile:text-16"
          value={query.keyword}
          onFocus={() => update({ open: true })}
          onBlur={() => onSearchChange((prev) => (isSearchActive(prev.query) || prev.tagMenu || prev.link ? prev : { ...prev, open: false }))}
          onChange={(e) => {
            const keyword = e.target.value
            onSearchChange((prev) => ({ ...withQuery(prev, { ...prev.query, keyword }), tagMenu: false }))
          }}
          onKeyDown={onKeyDown}
        />
        {open && (
          <>
            {active && !expanded && !tagMenu && (
              <>
                <span className="flex-none text-muted" aria-live="polite">
                  {index + 1} / {count}
                </span>
                <ActionButton icon="chevronLeft" label="上一個" layout="iconNarrow" disabled={count === 0} onClick={step(-1)} />
                <ActionButton icon="chevronRight" label="下一個" layout="iconNarrow" disabled={count === 0} onClick={step(1)} />
              </>
            )}
            <span className="mx-0.5 h-5.5 w-px flex-none bg-line" />
            <button
              type="button"
              aria-label={checked > 0 ? `標籤 ${checked}` : '標籤'}
              aria-expanded={tagMenu}
              title={withKey('依標籤篩選', shortcuts, 'tagFilter')}
              className={`flex h-9 flex-none cursor-pointer items-center gap-1.75 rounded-lg border-none px-2.75 font-family-inherit text-14 whitespace-nowrap mobile:h-11 ${
                tagMenu ? 'bg-accent-soft font-semibold text-accent-strong' : 'bg-transparent text-ink hover:bg-hover'
              }`}
              onClick={() => update({ tagMenu: !tagMenu })}
            >
              <Icon name="tag" size={18} />
              <span className="mobile:hidden">標籤</span>
              {checked > 0 && <span>{checked}</span>}
            </button>
            {active && !tagMenu && (
              <ActionButton icon={expanded ? 'chevronDown' : 'chevronUp'} label={expanded ? '收合清單' : '展開清單'} layout="iconNarrow" onClick={toggleList} />
            )}
            <ActionButton icon="close" label="結束搜尋" layout="iconNarrow" onClick={close} />
          </>
        )}
      </div>
    </div>
  )
}

/** 使用中時按 Esc 結束搜尋（標籤選單開著時由選單先處理） */
function SearchEscape({ store, onClose }: { store: EditorStore; onClose: () => void }) {
  useEditingEscape(store, onClose)
  return null
}
