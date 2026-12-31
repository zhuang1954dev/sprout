import type { BorderStyle, BorderWidth, TagAlign, TagPlacement, TagShape, TagTypeStyle } from '../../../core/model'
import { FONT_SIZES } from '../../../core/nodeStyle'
import { Segmented } from '../../page/Segmented'
import { isSide } from './placementStage'

type Options<T> = readonly (readonly [T, string])[]

const SHAPES: Options<TagShape> = [
  ['node', '同節點'],
  ['rounded', '圓角'],
  ['rect', '直角'],
  ['ellipse', '橢圓'],
  ['underline', '底線'],
]
const BORDER_WIDTHS: Options<BorderWidth> = [
  [0, '無'],
  [1, '1px'],
  [2, '2px'],
  [3, '3px'],
]
const BORDER_STYLES: Options<BorderStyle> = [
  ['solid', '實線'],
  ['dashed', '虛線'],
  ['dotted', '點線'],
]
const FILLS: Options<boolean> = [
  [true, '填滿'],
  [false, '只有框與字'],
]
const SIZES: Options<number> = FONT_SIZES.map((size) => [size, String(size)])

/** 對齊的文字：上下方為靠左、置中、靠右；左右邊為靠上、置中、靠下 */
const alignOptions = (placement: TagPlacement): Options<TagAlign> => [
  ['start', isSide(placement) ? '靠上' : '靠左'],
  ['center', '置中'],
  ['end', isSide(placement) ? '靠下' : '靠右'],
]

/** 類型外觀的選項（位置以外），點選即套用 */
export function TypeStyleFields({ style, onChange }: { style: TagTypeStyle; onChange: (patch: Partial<TagTypeStyle>) => void }) {
  const row = <T extends string | number | boolean>(label: string, options: Options<T>, value: T, change: (value: T) => void) => (
    <div className="flex min-h-10 items-center mobile:min-h-12">
      <span className="w-17 flex-none text-13 text-subtle">{label}</span>
      <Segmented label={label} options={options} value={value} onChange={change} />
    </div>
  )
  return (
    <>
      {row('對齊', alignOptions(style.placement), style.align, (align) => onChange({ align }))}
      {row('形狀', SHAPES, style.shape, (shape) => onChange({ shape }))}
      {row('框線粗細', BORDER_WIDTHS, style.borderWidth, (borderWidth) => onChange({ borderWidth }))}
      {row('框線線型', BORDER_STYLES, style.borderStyle, (borderStyle) => onChange({ borderStyle }))}
      {row('填色', FILLS, style.fill, (fill) => onChange({ fill }))}
      {row('字級', SIZES, style.fontSize, (fontSize) => onChange({ fontSize }))}
    </>
  )
}
