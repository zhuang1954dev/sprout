import type { ArrowDirection, BorderStyle, Relation } from '../../core/model'
import type { EditorStore } from '../../store/editorStore'
import { Icon } from '../Icon'
import { usePalette } from '../paletteContext'
import type { StyleOption } from './controls'
import { ColorRow, LinePreview, OptionRow, StyleAction, StyleRow } from './controls'

const ARROWS: StyleOption<ArrowDirection>[] = [
  { value: 'none', label: '無' },
  { value: 'target', label: '指向目標', preview: <Icon name="arrowRight" size={18} /> },
  { value: 'source', label: '指向起點', preview: <Icon name="arrowLeft" size={18} /> },
  { value: 'both', label: '雙向', preview: <Icon name="arrowBoth" size={18} /> },
]
const LINE_STYLES: StyleOption<BorderStyle>[] = [
  { value: 'solid', label: '實線', preview: <LinePreview /> },
  { value: 'dashed', label: '虛線', preview: <LinePreview line="dashed" /> },
  { value: 'dotted', label: '點線', preview: <LinePreview line="dotted" /> },
]
/** 關聯線預設顏色（與畫布上未選取的線相同） */
const RELATION_COLOR = '#5f5d58'

/** 關聯線的樣式選項：箭頭、顏色、線型、彎度 */
export function RelationStyleRows({ store, relation }: { store: EditorStore; relation: Relation }) {
  const palette = usePalette()
  const { style } = relation
  /** 合併樣式並移除值為 undefined 的欄位；沒有變化時不送出 */
  const setStyle = (patch: Relation['style']) => {
    const next = Object.fromEntries(Object.entries({ ...style, ...patch }).filter(([, v]) => v !== undefined))
    const same = Object.keys(next).length === Object.keys(style).length && Object.entries(next).every(([k, v]) => style[k as keyof typeof style] === v)
    if (!same) store.updateRelation(relation.id, { style: next })
  }
  const curved = relation.sourceControl !== undefined || relation.targetControl !== undefined
  return (
    <>
      <OptionRow label="箭頭" options={ARROWS} value={style.arrow ?? 'target'} onChange={(arrow) => setStyle({ arrow: arrow === 'target' ? undefined : arrow })} />
      <ColorRow
        key={relation.id}
        value={style.color}
        presets={palette.dark}
        fallback={RELATION_COLOR}
        onPreview={(color) => store.previewRelation(relation.id, { style: { ...style, color } })}
        onChange={(color) => setStyle({ color })}
      />
      <OptionRow
        label="線型"
        options={LINE_STYLES}
        value={style.lineStyle ?? 'dashed'}
        onChange={(lineStyle) => setStyle({ lineStyle: lineStyle === 'dashed' ? undefined : lineStyle })}
      />
      <StyleRow label="彎度">
        <StyleAction
          label="重設彎度"
          disabled={!curved}
          onClick={() => store.updateRelation(relation.id, { sourceControl: undefined, targetControl: undefined })}
        />
      </StyleRow>
    </>
  )
}
