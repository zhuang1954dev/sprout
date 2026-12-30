import type { ReactNode } from 'react'
import type { BorderStyle, BorderWidth, NodeShape, NodeStyle, TextAlign } from '../../core/model'
import { FONT_SIZES } from '../../core/nodeStyle'
import { Icon } from '../Icon'
import type { StyleFallbacks } from '../nodeAppearance'
import { usePalette } from '../paletteContext'
import type { StyleOption } from './controls'
import { ColorRow, LinePreview, OptionRow } from './controls'
import type { StyleItem } from './styleItems'

type Options<T> = StyleOption<T | undefined>[]

/** 選項中的字縮小顯示，24 才放得進按鈕 */
const FONT_PREVIEW_SCALE = 0.8

const DEFAULT = { value: undefined, label: '預設' }
const SIZES: Options<number> = FONT_SIZES.map((size) => ({
  value: size,
  label: String(size),
  preview: <span style={{ fontSize: size * FONT_PREVIEW_SCALE }}>{size}</span>,
}))
const ALIGNS: Options<TextAlign> = [
  { value: 'left', label: '靠左', preview: <Icon name="alignLeft" size={18} /> },
  { value: 'center', label: '置中', preview: <Icon name="alignCenter" size={18} /> },
  { value: 'right', label: '靠右', preview: <Icon name="alignRight" size={18} /> },
]
const BORDER_WIDTHS: Options<BorderWidth> = [
  { value: 0, label: '無' },
  { value: 1, label: '1px', preview: <LinePreview width={1} /> },
  { value: 2, label: '2px', preview: <LinePreview width={2} /> },
  { value: 3, label: '3px', preview: <LinePreview width={3} /> },
]
const BORDER_STYLES: Options<BorderStyle> = [
  { value: 'solid', label: '實線', preview: <LinePreview /> },
  { value: 'dashed', label: '虛線', preview: <LinePreview line="dashed" /> },
  { value: 'dotted', label: '點線', preview: <LinePreview line="dotted" /> },
]
const shapePreview = 'box-border block h-4.5 w-7.5 border-solid border-current'
const SHAPES: Options<NodeShape> = [
  { value: 'rounded', label: '圓角矩形', preview: <span className={`${shapePreview} rounded-md border`} /> },
  { value: 'rect', label: '矩形', preview: <span className={`${shapePreview} border`} /> },
  { value: 'ellipse', label: '橢圓', preview: <span className={`${shapePreview} rounded-ellipse border`} /> },
  { value: 'underline', label: '底線', preview: <span className={`${shapePreview} border-0 border-b`} /> },
]

const NODE_FALLBACKS: StyleFallbacks = { background: '#ffffff', color: '#1a202c', borderColor: '#a8a59c' }

export interface NodeStyleRowsProps {
  /** 樣式的對象；換對象時重設顏色的「自訂」 */
  id: string
  style: NodeStyle
  /** 顯示的項目，依此順序 */
  items: readonly StyleItem[]
  onPreview: (patch: Partial<NodeStyle>) => void
  onChange: (patch: Partial<NodeStyle>) => void
  /** 每一項都有「預設」（沿用上一層的樣式，例如備註沿用類型樣式）；節點的線型與外形沒有預設 */
  inherit?: boolean
  fallbacks?: StyleFallbacks
}

/** 節點、備註與備註類型共用的樣式選項，每個選項畫出套用後的樣子 */
export function NodeStyleRows({ id, style, items, onPreview, onChange, inherit = false, fallbacks = NODE_FALLBACKS }: NodeStyleRowsProps) {
  const palette = usePalette()
  const color = (key: 'color' | 'background' | 'borderColor', presets: readonly string[]) => (
    <ColorRow
      key={`${key}-${id}`}
      value={style[key]}
      presets={presets}
      fallback={fallbacks[key]}
      onPreview={(value) => onPreview({ [key]: value })}
      onChange={(value) => onChange({ [key]: value })}
    />
  )
  const rows: Record<StyleItem, () => ReactNode> = {
    color: () => color('color', palette.dark),
    background: () => color('background', palette.light),
    borderColor: () => color('borderColor', palette.dark),
    fontSize: () => <OptionRow key="fontSize" label="大小" options={[DEFAULT, ...SIZES]} value={style.fontSize} onChange={(fontSize) => onChange({ fontSize })} />,
    align: () => <OptionRow key="align" label="對齊" options={[DEFAULT, ...ALIGNS]} value={style.align} onChange={(align) => onChange({ align })} />,
    borderWidth: () => (
      <OptionRow key="borderWidth" label="粗細" options={[DEFAULT, ...BORDER_WIDTHS]} value={style.borderWidth} onChange={(borderWidth) => onChange({ borderWidth })} />
    ),
    borderStyle: () => (
      <OptionRow
        key="borderStyle"
        label="線型"
        options={inherit ? [DEFAULT, ...BORDER_STYLES] : BORDER_STYLES}
        value={inherit ? style.borderStyle : (style.borderStyle ?? 'solid')}
        onChange={(borderStyle) => onChange({ borderStyle: !inherit && borderStyle === 'solid' ? undefined : borderStyle })}
      />
    ),
    shape: () => (
      <OptionRow
        key="shape"
        label="外形"
        options={inherit ? [DEFAULT, ...SHAPES] : SHAPES}
        value={inherit ? style.shape : (style.shape ?? 'rounded')}
        onChange={(shape) => onChange({ shape })}
      />
    ),
  }
  return <>{items.map((item) => rows[item]())}</>
}
