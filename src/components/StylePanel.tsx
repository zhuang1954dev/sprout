import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import type { ArrowDirection, BorderStyle, BorderWidth, MindNode, NodeShape, NodeStyle, Relation, TextAlign } from '../core/model'
import type { RelationPatch } from '../core/relations'
import { relationsOf } from '../core/relations'
import type { EditorStore } from '../store/editorStore'
import { currentCanvas } from '../store/editorStore'
import { useEditorState } from '../store/useEditor'
import { commitEditing, inputEditor } from './editorBridge'
import { useCoverHeight } from './useCoverHeight'
import { ColorPicker } from './ColorPicker'
import { usePalette } from './paletteContext'
import { SidePanel } from './SidePanel'
import { toolbarButtonBase } from './ui'
import { useShortcutKeys, withKey } from './shortcutKeys'
import { FONT_SIZES } from '../core/nodeStyle'
import type { StyleFallbacks } from './nodeAppearance'
import { NOTE_STYLE_FALLBACKS } from './nodeAppearance'
import type { StyleItem } from './styleItems'
import { STYLE_ITEMS } from './styleItems'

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
const ALIGNS: [TextAlign, string][] = [
  ['left', '靠左'],
  ['center', '置中'],
  ['right', '靠右'],
]
const ARROWS: [ArrowDirection, string][] = [
  ['none', '無'],
  ['target', '指向目標'],
  ['source', '指向起點'],
  ['both', '雙向'],
]
const LINE_STYLES: [BorderStyle, string][] = [
  ['solid', '實線'],
  ['dashed', '虛線'],
  ['dotted', '點線'],
]
/** 關聯線預設顏色（與畫布上未選取的線相同） */
const RELATION_COLOR = '#5f5d58'
const SHAPES: [NodeShape, string][] = [
  ['rounded', '圓角矩形'],
  ['rect', '矩形'],
  ['ellipse', '橢圓'],
  ['underline', '底線'],
]

interface Props {
  store: EditorStore
  onClose: () => void
  /** 手機底部面板蓋住畫布的高度 */
  onCoverChange: (height: number) => void
}

/** 樣式面板的選項按鈕 */
export const styleOptionClass = `${toolbarButtonBase} px-2.5 py-1 text-13 aria-pressed:ring-1 aria-pressed:ring-accent mobile:min-h-9 mobile:min-w-0 mobile:flex-[1_0_auto] mobile:px-1 mobile:py-0 mobile:text-13 mobile:whitespace-nowrap`

export function StylePanel({ store, onClose, onCoverChange }: Props) {
  const ref = useRef<HTMLElement>(null)
  const state = useEditorState(store)
  const palette = usePalette()
  const relation = state.selectedRelationId ? relationsOf(currentCanvas(state))[state.selectedRelationId] : undefined
  const node = state.selectedId ? currentCanvas(state).nodes[state.selectedId] : undefined

  useCoverHeight(ref, onCoverChange)

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && store.getState().editingId === null) onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [store, onClose])

  const optionClass = styleOptionClass
  const [tab, setTab] = useState<StyleTab>('item')
  const item = relation ?? node
  /** 選取的項目有備註時才能切到備註 */
  const noteTab = tab === 'note' && item?.note !== undefined
  const tabs = item?.note !== undefined && (
    <StyleTabs itemLabel={relation ? '關聯線' : '節點'} tab={noteTab ? 'note' : 'item'} onChange={setTab} />
  )
  const noteFields = item && noteTab && (
    <div className="flex flex-col gap-1 px-4 py-3">
      <StyleFields
        id={`note-${item.id}`}
        style={item.noteStyle ?? {}}
        inherit
        fallbacks={NOTE_STYLE_FALLBACKS}
        optionClass={optionClass}
        onPreview={store.previewNoteStyle}
        onChange={(patch) => {
          commitEditing()
          store.setNoteStyle(patch)
        }}
      />
      <p className="m-0 mt-1 text-12 text-muted">「預設」沿用備註類型的樣式（在「設定」的「備註類型」調整）。</p>
    </div>
  )

  if (relation) {
    return (
      <SidePanel ref={ref} title="關聯線樣式" onClose={onClose}>
        {tabs}
        {noteFields || <RelationStyleFields store={store} relation={relation} colors={palette.dark} optionClass={optionClass} />}
      </SidePanel>
    )
  }

  return (
    <SidePanel ref={ref} title="樣式" onClose={onClose}>
      {tabs}
      {noteFields || (
        <>
          <NodeStyleFields store={store} node={node} optionClass={optionClass} keepEditing={false} />
          <WidthFields store={store} node={node} optionClass={optionClass} />
        </>
      )}
    </SidePanel>
  )
}

/** 「寬度」區：統一寬度（進入點選模式）、恢復自動寬度 */
function WidthFields({ store, node, optionClass }: { store: EditorStore; node: MindNode | undefined; optionClass: string }) {
  const keys = useShortcutKeys()
  const run = (action: () => void) => () => {
    commitEditing()
    action()
  }
  return (
    <div className="flex flex-col gap-1 px-4 pb-3">
      <div className="text-12 text-muted">寬度</div>
      <div className="flex flex-wrap items-center gap-1">
        <button
          type="button"
          title={withKey('點選其他節點，統一成最寬的寬度', keys, 'unifyWidth')}
          className={optionClass}
          disabled={!node}
          onMouseDown={(e) => e.preventDefault()}
          onClick={run(store.startUnifyWidth)}
        >
          統一寬度
        </button>
        <button
          type="button"
          title={withKey('恢復自動寬度', keys, 'resetWidth')}
          className={optionClass}
          disabled={node?.width === undefined}
          onMouseDown={(e) => e.preventDefault()}
          onClick={run(store.resetWidth)}
        >
          恢復自動寬度
        </button>
      </div>
    </div>
  )
}

/** 樣式面板調整的對象：節點（或線）本身、它的備註 */
type StyleTab = 'item' | 'note'

/** 選取的節點或線有備註時，面板上方的「節點｜備註」（線為「線｜備註」）切換 */
function StyleTabs({ itemLabel, tab, onChange }: { itemLabel: string; tab: StyleTab; onChange: (tab: StyleTab) => void }) {
  const tabs: [StyleTab, string][] = [
    ['item', itemLabel],
    ['note', '備註'],
  ]
  return (
    <div role="group" aria-label="樣式對象" className="mx-4 mt-3 flex rounded-lg bg-segment p-0.75">
      {tabs.map(([value, label]) => (
        <button
          key={value}
          type="button"
          aria-pressed={tab === value}
          className="h-7 flex-1 cursor-pointer rounded-md border-none bg-transparent font-family-inherit text-13 text-muted aria-pressed:bg-white aria-pressed:text-ink aria-pressed:shadow-segment mobile:h-9"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => onChange(value)}
        >
          {label}
        </button>
      ))}
    </div>
  )
}

interface ItemsProps {
  /** 顯示的項目（依 STYLE_ITEMS 的順序）；預設全部 */
  items?: readonly StyleItem[]
  /** 只在手機顯示的項目 */
  mobileOnly?: readonly StyleItem[]
  /** 項目名稱與選項排在同一列 */
  inline?: boolean
}

interface NodeFieldsProps extends ItemsProps {
  store: EditorStore
  node: MindNode | undefined
  optionClass: string
  /** 在編輯面板中設定時不結束編輯 */
  keepEditing: boolean
}

/** 節點樣式欄位：樣式面板與編輯面板共用 */
export function NodeStyleFields({ store, node, optionClass, keepEditing, items, mobileOnly, inline }: NodeFieldsProps) {
  return (
    <div className={`flex flex-col gap-1 px-4 ${inline ? 'py-2' : 'py-3'}`}>
      {!node && <p className="m-0 mb-1 text-12 text-subtle">請先選取節點</p>}
      <StyleFields
        id={node?.id ?? ''}
        style={node?.style ?? {}}
        disabled={!node}
        optionClass={optionClass}
        items={items}
        mobileOnly={mobileOnly}
        inline={inline}
        onPreview={(patch) => {
          // 編輯中選取了文字時，文字色只套用到選取的文字，不預覽整個節點
          if (keepEditing && isTextPatch(patch) && inputEditor()?.hasSelection?.()) return
          store.previewStyle(patch)
        }}
        onChange={(patch) => {
          if (!keepEditing) commitEditing()
          else if (isTextPatch(patch) && inputEditor()?.applyTextStyle?.(patch)) return
          store.setStyle(patch)
        }}
      />
    </div>
  )
}

/** 只修改文字色、字體大小（編輯中可以只套用到選取的文字） */
const isTextPatch = (patch: Partial<NodeStyle>) => Object.keys(patch).every((key) => key === 'color' || key === 'fontSize')

const NODE_FALLBACKS: StyleFallbacks = { background: '#ffffff', color: '#1a202c', borderColor: '#a8a59c' }

interface StyleFieldsProps extends ItemsProps {
  /** 樣式的對象；換對象時重設顏色選項的「自訂」 */
  id: string
  style: NodeStyle
  disabled?: boolean
  optionClass: string
  onPreview: (patch: Partial<NodeStyle>) => void
  onChange: (patch: Partial<NodeStyle>) => void
  /** 每一項都有「預設」（沿用上一層的樣式，例如備註沿用類型樣式）；節點的線型與形狀沒有預設 */
  inherit?: boolean
  fallbacks?: StyleFallbacks
}

const ITEM_LABELS: Record<StyleItem, string> = {
  color: '文字色',
  fontSize: '字體大小',
  align: '對齊',
  background: '背景色',
  borderColor: '框線色',
  borderWidth: '框線粗細',
  borderStyle: '框線線型',
  shape: '形狀',
}

/** 樣式欄位：文字色、字體大小、對齊、背景色、框線色、框線粗細、框線線型、形狀 */
export function StyleFields({
  id,
  style,
  disabled = false,
  optionClass,
  onPreview,
  onChange,
  inherit = false,
  fallbacks = NODE_FALLBACKS,
  items = STYLE_ITEMS,
  mobileOnly = [],
  inline = false,
}: StyleFieldsProps) {
  const palette = usePalette()

  const option = (key: string, label: string, active: boolean, patch: Partial<NodeStyle>) => (
    <button
      key={key}
      type="button"
      title={label}
      aria-pressed={active}
      className={optionClass}
      disabled={disabled}
      onMouseDown={(e) => e.preventDefault()}
      onClick={() => onChange(patch)}
    >
      {label}
    </button>
  )

  const fields: Record<StyleItem, ReactNode> = {
    color: (
      <ColorPicker
        key={`color-${id}`}
        value={style.color}
        presets={palette.dark}
        fallback={fallbacks.color}
        disabled={disabled}
        onPreview={(color) => onPreview({ color })}
        onChange={(color) => onChange({ color })}
      />
    ),
    fontSize: (
      <div className="mb-1 flex flex-wrap items-center gap-1">
        {option('size-default', '預設', style.fontSize === undefined, { fontSize: undefined })}
        {FONT_SIZES.map((s) => option(`size-${s}`, String(s), style.fontSize === s, { fontSize: s }))}
      </div>
    ),
    align: (
      <div className="mb-1 flex flex-wrap items-center gap-1">
        {option('align-default', '預設', style.align === undefined, { align: undefined })}
        {ALIGNS.map(([value, label]) => option(`align-${value}`, label, style.align === value, { align: value }))}
      </div>
    ),
    background: (
      <ColorPicker
        key={`bg-${id}`}
        value={style.background}
        presets={palette.light}
        fallback={fallbacks.background}
        disabled={disabled}
        onPreview={(background) => onPreview({ background })}
        onChange={(background) => onChange({ background })}
      />
    ),
    borderColor: (
      <ColorPicker
        key={`border-${id}`}
        value={style.borderColor}
        presets={palette.dark}
        fallback={fallbacks.borderColor}
        disabled={disabled}
        onPreview={(borderColor) => onPreview({ borderColor })}
        onChange={(borderColor) => onChange({ borderColor })}
      />
    ),
    borderWidth: (
      <div className="mb-1 flex flex-wrap items-center gap-1">
        {option('border-width-default', '預設', style.borderWidth === undefined, { borderWidth: undefined })}
        {BORDER_WIDTHS.map(([w, label]) => option(`border-width-${w}`, label, style.borderWidth === w, { borderWidth: w }))}
      </div>
    ),
    borderStyle: (
      <div className="mb-1 flex flex-wrap items-center gap-1">
        {inherit && option('border-style-default', '預設', style.borderStyle === undefined, { borderStyle: undefined })}
        {BORDER_STYLES.map(([value, label]) =>
          inherit
            ? option(`border-style-${value}`, label, style.borderStyle === value, { borderStyle: value })
            : option(`border-style-${value}`, label, (style.borderStyle ?? 'solid') === value, {
                borderStyle: value === 'solid' ? undefined : value,
              }),
        )}
      </div>
    ),
    shape: (
      <div className="mb-1 flex flex-wrap items-center gap-1">
        {inherit && option('shape-default', '預設', style.shape === undefined, { shape: undefined })}
        {SHAPES.map(([value, label]) =>
          option(`shape-${value}`, label, inherit ? style.shape === value : (style.shape ?? 'rounded') === value, { shape: value }),
        )}
      </div>
    ),
  }

  return (
    <>
      {STYLE_ITEMS.filter((item) => items.includes(item)).map((item) => (
        <div key={item} className={mobileOnly.includes(item) ? 'hidden mobile:contents' : 'contents'}>
          {inline ? (
            // 名稱與選項同一列；「自訂」的選色器換到下一列
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 [&>*:nth-child(n+3)]:basis-full [&>div]:mb-0">
              <div className="w-14 flex-none text-12 text-muted">{ITEM_LABELS[item]}</div>
              {fields[item]}
            </div>
          ) : (
            <>
              <div className="text-12 text-muted">{ITEM_LABELS[item]}</div>
              {fields[item]}
            </>
          )}
        </div>
      ))}
    </>
  )
}

interface RelationFieldsProps {
  store: EditorStore
  relation: Relation
  colors: string[]
  optionClass: string
}

function RelationStyleFields({ store, relation, colors, optionClass }: RelationFieldsProps) {
  const { style } = relation
  const update = (patch: RelationPatch) => {
    commitEditing()
    store.updateRelation(relation.id, patch)
  }
  /** 合併樣式並移除值為 undefined 的欄位；沒有變化時不送出 */
  const setStyle = (patch: Relation['style']) => {
    const next = Object.fromEntries(Object.entries({ ...style, ...patch }).filter(([, v]) => v !== undefined))
    const same = Object.keys(next).length === Object.keys(style).length && Object.entries(next).every(([k, v]) => style[k as keyof typeof style] === v)
    if (!same) update({ style: next })
  }
  const option = (key: string, label: string, active: boolean, run: () => void) => (
    <button
      key={key}
      type="button"
      title={label}
      aria-pressed={active}
      className={optionClass}
      onMouseDown={(e) => e.preventDefault()}
      onClick={run}
    >
      {label}
    </button>
  )
  const curved = relation.sourceControl !== undefined || relation.targetControl !== undefined

  return (
    <div className="flex flex-col gap-1 px-4 py-3">
      <div className="text-12 text-muted">箭頭</div>
      <div className="mb-1 flex flex-wrap items-center gap-1">
        {ARROWS.map(([value, label]) =>
          option(`arrow-${value}`, label, (style.arrow ?? 'target') === value, () =>
            setStyle({ arrow: value === 'target' ? undefined : value }),
          ),
        )}
      </div>
      <div className="text-12 text-muted">顏色</div>
      <ColorPicker
        key={`relation-color-${relation.id}`}
        value={style.color}
        presets={colors}
        fallback={RELATION_COLOR}
        disabled={false}
        onPreview={(color) => store.previewRelation(relation.id, { style: { ...style, color } })}
        onChange={(color) => setStyle({ color })}
      />
      <div className="text-12 text-muted">線型</div>
      <div className="mb-1 flex flex-wrap items-center gap-1">
        {LINE_STYLES.map(([value, label]) =>
          option(`line-${value}`, label, (style.lineStyle ?? 'dashed') === value, () =>
            setStyle({ lineStyle: value === 'dashed' ? undefined : value }),
          ),
        )}
      </div>
      <div className="mt-1">
        <button
          type="button"
          className={optionClass}
          disabled={!curved}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => update({ sourceControl: undefined, targetControl: undefined })}
        >
          重設彎度
        </button>
      </div>
    </div>
  )
}
