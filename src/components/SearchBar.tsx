import { useEffect, useRef, useState } from 'react'
import type { KeyboardEvent as ReactKeyboardEvent } from 'react'
import type { Tag } from '../core/model'
import type { SearchQuery } from '../core/search'
import { comboFromEvent, matchAction } from '../core/shortcuts'
import { Icon } from './Icon'
import { useShortcutKeys, withKey } from './shortcutKeys'

interface Props {
  query: SearchQuery
  tags: Tag[]
  /** 符合數；沒有篩選時為 null */
  count: number | null
  /** 目前跳到第幾個（從 0 起算）；還沒跳轉時為 null */
  index: number | null
  focusRequest: number
  tagMenuRequest: number
  onQueryChange: (query: SearchQuery) => void
  onNext: () => void
  onPrev: () => void
  onClose: () => void
}

const barButton =
  'flex size-8 flex-none cursor-pointer items-center justify-center rounded-lg border-none bg-transparent p-0 font-family-inherit text-13 text-icon hover:enabled:bg-hover disabled:cursor-default disabled:text-faint mobile:size-10'

function statusText(count: number | null, index: number | null): string {
  if (count === null) return ''
  if (count === 0) return '沒有符合的項目'
  return index === null ? `${count} 個符合` : `${index + 1} / ${count}`
}

export function SearchBar({ query, tags, count, index, focusRequest, tagMenuRequest, onQueryChange, onNext, onPrev, onClose }: Props) {
  const shortcuts = useShortcutKeys()
  const inputRef = useRef<HTMLInputElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  const [menuOpen, setMenuOpen] = useState(tagMenuRequest > 0)
  const [seenMenuRequest, setSeenMenuRequest] = useState(tagMenuRequest)
  if (seenMenuRequest !== tagMenuRequest) {
    setSeenMenuRequest(tagMenuRequest)
    if (tagMenuRequest > 0) setMenuOpen(true)
  }

  useEffect(() => {
    inputRef.current?.focus()
    inputRef.current?.select()
  }, [focusRequest])

  useEffect(() => {
    if (!menuOpen) return
    const onPointerDown = (e: PointerEvent) => {
      if (!menuRef.current?.contains(e.target as Node)) setMenuOpen(false)
    }
    document.addEventListener('pointerdown', onPointerDown)
    return () => document.removeEventListener('pointerdown', onPointerDown)
  }, [menuOpen])

  const onKeyDown = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    if (e.nativeEvent.isComposing) return
    if (e.key === 'Escape') {
      e.preventDefault()
      if (menuOpen) setMenuOpen(false)
      else onClose()
      return
    }
    const action = matchAction(shortcuts, 'node', comboFromEvent(e.nativeEvent))
    if (action === 'search') {
      e.preventDefault()
      inputRef.current?.focus()
      inputRef.current?.select()
      return
    }
    if (action === 'tagFilter') {
      e.preventDefault()
      setMenuOpen(true)
      return
    }
    if (e.key === 'Enter' && e.target === inputRef.current) {
      e.preventDefault()
      if (e.shiftKey) onPrev()
      else onNext()
    }
  }

  const toggleTag = (id: string) => {
    const tagIds = query.tagIds.includes(id) ? query.tagIds.filter((t) => t !== id) : [...query.tagIds, id]
    onQueryChange({ ...query, tagIds })
  }

  const status = statusText(count, index)
  const canJump = count !== null && count > 0
  const checked = query.tagIds.filter((id) => tags.some((tag) => tag.id === id)).length

  return (
    <div
      className="mind-controls absolute top-3 right-3 z-2 flex cursor-default items-center gap-0.5 rounded-xl border border-line-soft bg-white p-0.75 text-13 text-icon shadow-controls mobile:inset-x-2 mobile:top-2"
      onKeyDown={onKeyDown}
    >
      <span className="flex-none pl-1.5 text-subtle">
        <Icon name="search" size={16} />
      </span>
      <input
        ref={inputRef}
        type="text"
        aria-label="搜尋"
        placeholder="搜尋"
        enterKeyHint="search"
        className="w-40 min-w-0 flex-1 border-none bg-transparent px-1.5 py-1 font-family-inherit text-14 text-ink outline-none mobile:w-auto mobile:text-16"
        value={query.keyword}
        onChange={(e) => onQueryChange({ ...query, keyword: e.target.value })}
      />
      <div ref={menuRef} className="relative flex-none mobile:static">
        <button
          type="button"
          aria-label="依標籤篩選"
          aria-expanded={menuOpen}
          title={withKey('標籤', shortcuts, 'tagFilter')}
          className={`${barButton} w-auto gap-1 px-2 mobile:w-auto ${checked > 0 ? 'text-accent-strong' : ''}`}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => setMenuOpen((open) => !open)}
        >
          <Icon name="tag" size={16} />
          <span className="mobile:hidden">標籤</span>
          {checked > 0 && <span>{checked}</span>}
        </button>
        {menuOpen && (
          <div className="absolute top-full right-0 mt-1.5 max-h-72 w-56 overflow-y-auto mobile:left-0 mobile:w-auto rounded-lg border border-line-soft bg-white p-1 shadow-panel">
            {tags.length === 0 ? (
              <div className="px-2.5 py-2 text-subtle">這個檔案沒有標籤</div>
            ) : (
              tags.map((tag) => {
                const on = query.tagIds.includes(tag.id)
                return (
                  <button
                    key={tag.id}
                    type="button"
                    role="menuitemcheckbox"
                    aria-checked={on}
                    className="flex w-full cursor-pointer items-center gap-2 rounded-md border-none bg-transparent px-2.5 py-1.5 text-left font-family-inherit text-14 text-ink hover:bg-hover mobile:py-2.5"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => toggleTag(tag.id)}
                  >
                    <span className={`flex size-4 flex-none items-center justify-center rounded-xs border ${on ? 'border-accent bg-accent text-white' : 'border-faint'}`}>
                      {on && <Icon name="check" size={12} />}
                    </span>
                    <span className="size-2.5 flex-none rounded-full" style={{ background: tag.color }} />
                    <span className="min-w-0 truncate">{tag.name}</span>
                  </button>
                )
              })
            )}
          </div>
        )}
      </div>
      {status && <span className="flex-none px-1.5 whitespace-nowrap text-subtle" aria-live="polite">{status}</span>}
      <button
        type="button"
        aria-label="上一個"
        title="上一個（Shift+Enter）"
        className={barButton}
        disabled={!canJump}
        onMouseDown={(e) => e.preventDefault()}
        onClick={onPrev}
      >
        <Icon name="chevronUp" size={18} />
      </button>
      <button
        type="button"
        aria-label="下一個"
        title="下一個（Enter）"
        className={barButton}
        disabled={!canJump}
        onMouseDown={(e) => e.preventDefault()}
        onClick={onNext}
      >
        <Icon name="chevronDown" size={18} />
      </button>
      <button
        type="button"
        aria-label="關閉搜尋"
        title="關閉"
        className={barButton}
        onMouseDown={(e) => e.preventDefault()}
        onClick={onClose}
      >
        <Icon name="close" size={18} />
      </button>
    </div>
  )
}
