import { useEffect, useRef } from 'react'
import type { CSSProperties } from 'react'
import { isLightColor } from '../../core/color'
import type { Tag } from '../../core/model'
import { tagsByType } from '../../core/tagChoices'
import type { EditorStore } from '../../store/editorStore'
import { currentFile } from '../../store/editorStore'
import { useEditorState } from '../../store/useEditor'
import { Icon } from '../Icon'
import { ActionButton } from '../page/ActionButton'
import { clearMark, MARKED, MENU_ITEM, runMenuKey, usePanelMenuKeys } from '../page/menuKeys'
import { useCoverHeight } from '../useCoverHeight'
import { useEditingEscape } from '../useEditingEscape'
import { isTextInput } from '../useShortcuts'
import { solidTagStyle } from './solidTagStyle'
import { isTagInput } from './inputTag'
import { TagNameInput } from './TagNameInput'
import type { TagPicker } from './useTagPicker'

interface Props {
  store: EditorStore
  picker: TagPicker
  /** beside：節點下方，輸入框在節點上；sheet：手機底部，輸入框在清單下方 */
  variant: 'beside' | 'sheet'
  /** beside 的位置 */
  style?: CSSProperties
  onManage: () => void
  onClose: () => void
  /** 手機底部面板蓋住畫布的高度 */
  onCoverChange: (height: number) => void
}

const VARIANTS: Record<Props['variant'], string> = {
  beside: 'absolute z-5 cursor-default touch-auto rounded-xl border border-line shadow-panel',
  sheet: 'absolute inset-x-0 bottom-0 z-21 max-h-[calc(var(--app-height,100vh)*0.6)] rounded-t-xl border-t border-t-line shadow-panel-up',
}

/** 可以貼在節點上的標籤：依類型列出，輸入名稱時只列出符合的 */
export function TagPickerPanel({ store, picker, variant, style, onManage, onClose, onCoverChange }: Props) {
  const ref = useRef<HTMLElement>(null)
  const file = currentFile(useEditorState(store))
  const { create, matches } = picker.choices
  useCoverHeight(ref, onCoverChange)
  useEditingEscape(store, onClose)
  // 焦點在編輯區等其他輸入框時，按鍵留給該輸入框；沒有標示時 Enter 仍加入輸入的名稱
  usePanelMenuKeys({
    accepts: (target) => !isTextInput(target) || isTagInput(target),
    onKey: (action, e) => runMenuKey(ref.current, action, e.target, true),
  })
  useEffect(() => clearMark(ref.current), [picker.input, picker.nodeId])

  const groups = tagsByType(file).filter(({ tags }) => tags.length > 0)
  const error = picker.error && (
    <p role="alert" className="m-0 px-3 pt-2 text-13 text-danger">
      {picker.error}
    </p>
  )

  return (
    <aside
      ref={ref}
      aria-label="標籤"
      data-panel="tag"
      className={`mind-controls box-border flex flex-col bg-white text-ink ${VARIANTS[variant]}`}
      style={style}
      // 按標籤時，焦點留在輸入框
      onMouseDown={(e) => !(e.target as Element).closest('input') && e.preventDefault()}
    >
      {variant === 'beside' && error}
      <div className="min-h-0 overflow-y-auto pt-1">
        {create !== null && !picker.error && (
          <button
            type="button"
            {...MENU_ITEM}
            className={`mx-1 mb-1 box-border flex h-10 w-[calc(100%_-_--spacing(2))] ${MARKED} cursor-pointer items-center gap-2.75 rounded-lg border-none bg-accent-soft px-3 text-left font-family-inherit text-14 text-accent-strong mobile:h-11`}
            onClick={picker.submit}
          >
            <Icon name="plus" size={18} />
            <span className="min-w-0 flex-1 truncate">新增「{create}」</span>
            <span className="text-12 text-subtle mobile:hidden">Enter</span>
          </button>
        )}
        {matches ? (
          matches.length > 0 && <TagGroup label="符合的標籤" tags={matches} picker={picker} />
        ) : groups.length > 0 ? (
          groups.map(({ type, tags }) => <TagGroup key={type.id} label={type.name} tags={tags} picker={picker} />)
        ) : (
          create === null && <p className="m-0 px-3 pt-2 pb-3 text-13 text-subtle">這個檔案還沒有標籤</p>
        )}
      </div>
      {variant === 'beside' ? (
        matches === null && (
          <div className="flex-none border-t border-t-line p-1">
            <button
              type="button"
              {...MENU_ITEM}
              className={`${MARKED} box-border flex h-10 w-full cursor-pointer items-center gap-2.75 rounded-lg border-none bg-transparent px-3 text-left font-family-inherit text-14 text-ink hover:bg-hover`}
              onClick={onManage}
            >
              <Icon name="sliders" size={18} />
              <span className="flex-1">整理標籤</span>
              <Icon name="chevronRight" size={16} />
            </button>
          </div>
        )
      ) : (
        <div className="flex-none border-t border-t-line">
          {error}
          <div className="flex items-center gap-1 p-2">
            <TagNameInput
              value={picker.input}
              placeholder="輸入標籤名稱"
              full={picker.full}
              aria-invalid={picker.error !== null}
              className="box-border h-11 min-w-0 flex-1 rounded-lg border border-line bg-white px-3 font-family-inherit text-16 text-ink outline-none placeholder:text-subtle focus:border-accent read-only:bg-tile read-only:placeholder:text-faint not-read-only:aria-invalid:border-danger"
              onChange={picker.setInput}
              onSubmit={picker.submit}
            />
            <ActionButton icon="sliders" label="整理標籤" layout="icon" onClick={onManage} />
            <button
              type="button"
              className="h-11 flex-none cursor-pointer rounded-lg border-none bg-accent px-2.75 font-family-inherit text-14 font-semibold text-white"
              onClick={onClose}
            >
              完成
            </button>
          </div>
        </div>
      )}
    </aside>
  )
}

function TagGroup({ label, tags, picker }: { label: string; tags: readonly Tag[]; picker: TagPicker }) {
  return (
    <section aria-label={label}>
      <h3 className="m-0 truncate px-3 pt-2 pb-1 text-12 font-normal text-subtle">{label}</h3>
      <div className="flex flex-wrap gap-2 px-3 pt-1 pb-2.5">
        {tags.map((tag) => (
          <TagToggle key={tag.id} tag={tag} on={picker.isOn(tag)} disabled={picker.full && !picker.isOn(tag)} onClick={() => picker.toggle(tag)} />
        ))}
      </div>
    </section>
  )
}

/** 已貼在節點上的標籤填色並打勾，其他只有外框 */
function TagToggle({ tag, on, disabled, onClick }: { tag: Tag; on: boolean; disabled: boolean; onClick: () => void }) {
  const light = isLightColor(tag.color)
  const style: CSSProperties = on
    ? solidTagStyle(tag.color)
    : { background: 'var(--color-white)', color: light ? 'var(--color-ink)' : tag.color, borderColor: light ? 'var(--color-line)' : tag.color }
  return (
    <button
      type="button"
      {...MENU_ITEM}
      aria-pressed={on}
      disabled={disabled}
      className={`${MARKED} box-border flex h-7 max-w-full cursor-pointer items-center gap-1.25 rounded-full border px-2.75 font-family-inherit text-13 disabled:cursor-default disabled:opacity-40 mobile:h-9 mobile:px-3.5`}
      style={style}
      onClick={onClick}
    >
      {on && <Icon name="check" size={13} />}
      <span className="truncate">{tag.name}</span>
    </button>
  )
}
