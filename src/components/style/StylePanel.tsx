import { useRef, useState } from 'react'
import type { CSSProperties } from 'react'
import type { MindNode } from '../../core/model'
import { relationsOf } from '../../core/relations'
import type { EditorStore } from '../../store/editorStore'
import { currentLive } from '../../store/editorStore'
import { useEditorState } from '../../store/useEditor'
import { commitEditing, saveEditing } from '../editorBridge'
import { NOTE_STYLE_FALLBACKS } from '../nodeAppearance'
import { ActionButton } from '../page/ActionButton'
import { Popover } from '../page/Popover'
import { PopoverItem } from '../page/PopoverItem'
import { useShortcutKeys, withKey } from '../shortcutKeys'
import { useCoverHeight } from '../useCoverHeight'
import { useEditingEscape } from '../useEditingEscape'
import { StyleAction, StyleRow } from './controls'
import { NodeStyleRows } from './NodeStyleRows'
import { RelationStyleRows } from './RelationStyleRows'
import { StyleGroupList } from './StyleGroupList'
import type { StyleGroup } from './styleItems'
import { STYLE_GROUPS } from './styleItems'
import type { StylePanelView, StyleTarget } from './useStylePanel'

interface Props {
  store: EditorStore
  view: StylePanelView
  /** beside：節點旁邊；docked：固定在右側；sheet：手機底部 */
  variant: 'beside' | 'docked' | 'sheet'
  /** 空間足夠時四組全部列出；否則一次顯示一組 */
  showAll?: boolean
  /** beside 的位置 */
  style?: CSSProperties
  onClose: () => void
  /** 手機底部面板蓋住畫布的高度 */
  onCoverChange: (height: number) => void
}

const VARIANTS: Record<Props['variant'], string> = {
  // 位置選單展開時，要在面板寬度的拖曳線（z-10）上面
  beside: 'absolute z-5 has-[[role=dialog]]:z-12 cursor-default touch-auto rounded-xl border border-line shadow-panel',
  docked: 'min-h-0 flex-2 not-first:border-t not-first:border-t-line-soft',
  sheet: 'absolute inset-x-0 bottom-0 z-21 max-h-[calc(var(--app-height,100vh)*0.6)] rounded-t-xl border-t border-t-line pb-3 shadow-panel-up',
}

/** 可以輸入的元素：點擊時照常取得焦點 */
const NATIVE_CONTROL = 'input'

/** 樣式面板：設定選取的節點、關聯線或它們的備註；編輯中開啟時不結束編輯 */
export function StylePanel({ store, view, variant, showAll = false, style, onClose, onCoverChange }: Props) {
  const ref = useRef<HTMLElement>(null)
  const state = useEditorState(store)
  const canvas = currentLive(state)
  const relation = state.selectedRelationId ? relationsOf(canvas)[state.selectedRelationId] : undefined
  const node = state.selectedId ? canvas.nodes[state.selectedId] : undefined
  const item = relation ?? node
  /** 選取的項目有備註時才能切到備註 */
  const note = view.target === 'note' && item?.note !== undefined
  const grouped = !relation || note

  useCoverHeight(ref, onCoverChange)
  useEditingEscape(store, onClose)

  const rows = (group: StyleGroup) => {
    const { items } = STYLE_GROUPS.find((entry) => entry.group === group)!
    if (note)
      return (
        <NodeStyleRows
          id={`note-${item.id}`}
          style={item.noteStyle ?? {}}
          items={items}
          inherit
          fallbacks={NOTE_STYLE_FALLBACKS}
          onPreview={store.previewNoteStyle}
          onChange={store.setNoteStyle}
        />
      )
    return (
      <>
        <NodeStyleRows id={node?.id ?? ''} style={node?.style ?? {}} items={items} onPreview={store.previewStyle} onChange={store.setStyle} />
        {group === 'shape' && <WidthRow store={store} node={node} />}
      </>
    )
  }

  return (
    <aside
      ref={ref}
      aria-label={relation ? '關聯線樣式' : '樣式'}
      data-panel="style"
      className={`mind-controls box-border flex flex-col bg-white text-ink ${VARIANTS[variant]}`}
      style={style}
      // 編輯中按面板的按鈕時，焦點留在編輯區
      onMouseDown={(e) => !(e.target as Element).closest(NATIVE_CONTROL) && e.preventDefault()}
    >
      <div className="@container flex h-11.5 flex-none items-center gap-0.5 border-b border-b-line px-1.5">
        {grouped && !showAll ? (
          STYLE_GROUPS.map(({ group, label, icon }) => (
            <ActionButton key={group} icon={icon} label={label} layout="tab" pressed={view.group === group} onClick={() => view.setGroup(group)} />
          ))
        ) : (
          <span className="pl-2.5 text-15 font-semibold">{relation ? '關聯線' : '樣式'}</span>
        )}
        <span className="flex-1" />
        {variant === 'sheet' ? (
          <button
            type="button"
            className="h-9 flex-none cursor-pointer rounded-lg border-none bg-accent px-2.25 font-family-inherit text-14 font-semibold text-white"
            onClick={onClose}
          >
            完成
          </button>
        ) : (
          <>
            <PositionMenu view={view} />
            <ActionButton icon="close" label="關閉樣式" title="關閉（Esc）" layout="icon" onClick={onClose} />
          </>
        )}
      </div>
      <div className="min-h-0 overflow-y-auto pt-1 pb-1.5">
        {item?.note !== undefined && <TargetSwitch itemLabel={relation ? '關聯線' : '節點'} value={note ? 'note' : 'item'} onChange={view.setTarget} />}
        {!item && <p className="m-0 px-3.5 pt-2 text-13 text-subtle">請先選取節點</p>}
        <fieldset disabled={!item} className="contents">
          {!grouped && relation ? (
            <RelationStyleRows store={store} relation={relation} />
          ) : showAll ? (
            <StyleGroupList>{(_, group) => rows(group)}</StyleGroupList>
          ) : (
            // 手機四組的高度相同（以最多的三列為準），切換時面板不跳動
            <div className={variant === 'sheet' ? 'min-h-34.5' : ''}>{rows(view.group)}</div>
          )}
        </fieldset>
        {note && <p className="m-0 px-3.5 pt-1 text-12 text-muted">「預設」沿用備註類型的樣式（在「設定」的「備註類型」調整）。</p>}
      </div>
    </aside>
  )
}

/** 選擇面板的位置：節點旁邊、固定在右側 */
function PositionMenu({ view }: { view: StylePanelView }) {
  const keys = useShortcutKeys()
  const button = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  const item = (position: StylePanelView['position'], label: string, icon: 'layout' | 'dockRight') => (
    <PopoverItem
      icon={icon}
      label={withKey(label, keys, position === 'beside' ? 'styleBeside' : 'styleRight')}
      active={view.position === position}
      onClick={() => {
        setOpen(false)
        view.setPosition(position)
      }}
    />
  )
  return (
    <>
      <ActionButton
        ref={button}
        icon="dockRight"
        label="樣式面板的位置"
        layout="icon"
        active={open || view.position === 'right'}
        expanded={open}
        onClick={() => setOpen(!open)}
      />
      {open && (
        <Popover label="樣式面板的位置" anchor={button} placement="below" className="w-50" list onClose={() => setOpen(false)}>
          {item('beside', '節點旁邊', 'layout')}
          {item('right', '固定在右側', 'dockRight')}
        </Popover>
      )}
    </>
  )
}

/** 選取的節點或線有備註時的「節點｜備註」（線為「關聯線｜備註」）切換 */
function TargetSwitch({ itemLabel, value, onChange }: { itemLabel: string; value: StyleTarget; onChange: (target: StyleTarget) => void }) {
  const targets: [StyleTarget, string][] = [
    ['item', itemLabel],
    ['note', '備註'],
  ]
  return (
    <div className="px-3.5 pt-1.5 pb-0.5 mobile:px-2.5">
      <div role="group" aria-label="樣式對象" className="inline-flex rounded-lg bg-segment p-0.75">
        {targets.map(([target, label]) => (
          <button
            key={target}
            type="button"
            aria-pressed={value === target}
            className="h-6.5 cursor-pointer rounded-md border-none bg-transparent px-2.25 font-family-inherit text-13 text-muted aria-pressed:bg-white aria-pressed:text-ink aria-pressed:shadow-segment mobile:h-9 mobile:px-4"
            onClick={() => onChange(target)}
          >
            {label}
          </button>
        ))}
      </div>
    </div>
  )
}

/** 統一寬度（進入點選模式，先結束編輯）、恢復自動寬度（仍在編輯中） */
function WidthRow({ store, node }: { store: EditorStore; node: MindNode | undefined }) {
  const keys = useShortcutKeys()
  const unify = () => {
    commitEditing()
    store.startUnifyWidth()
  }
  const reset = () => {
    saveEditing()
    store.resetWidth()
  }
  return (
    <StyleRow label="寬度">
      <StyleAction label="統一寬度" title={withKey('點選其他節點，統一成最寬的寬度', keys, 'unifyWidth')} onClick={unify} />
      <StyleAction
        label="恢復自動寬度"
        title={withKey('恢復自動寬度', keys, 'resetWidth')}
        disabled={node?.width === undefined}
        onClick={reset}
      />
    </StyleRow>
  )
}
