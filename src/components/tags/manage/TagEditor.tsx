import { useEffect, useRef, useState } from 'react'
import type { RefObject } from 'react'
import type { Tag } from '../../../core/model'
import { hasInnerSpace } from '../../../core/tagChoices'
import { normalizeTagName } from '../../../core/tags'
import type { EditorStore } from '../../../store/editorStore'
import { Icon } from '../../Icon'
import { isMobile } from '../../mobile'
import { ColorSwatches } from '../../page/ColorSwatches'
import { Popover } from '../../page/Popover'
import { usePalette } from '../../paletteContext'
import { TagNameInput } from '../TagNameInput'
import { SPACE_ERROR } from '../useTagPicker'

interface Props {
  store: EditorStore
  tag: Tag
  anchor: RefObject<HTMLElement | null>
  /** 調整自訂顏色時的預覽 */
  onPreview: (color: string | null) => void
  onDelete: () => void
  onClose: () => void
}

/** 點標籤後的小視窗：改名、改顏色、刪除。名稱按 Enter 或點其他地方完成，Esc 不修改名稱 */
export function TagEditor({ store, tag, anchor, onPreview, onDelete, onClose }: Props) {
  const palette = usePalette()
  const input = useRef<HTMLInputElement>(null)
  const closed = useRef(false)
  const [name, setName] = useState(tag.name)
  const [rejected, setRejected] = useState(false)
  // 手機先不出現鍵盤，避免蓋住顏色
  useEffect(() => {
    if (!isMobile()) input.current?.select()
  }, [])

  const close = () => {
    closed.current = true
    onClose()
  }
  /** 回傳是否可以關閉 */
  const rename = () => {
    if (hasInnerSpace(name)) {
      setRejected(true)
      return false
    }
    const next = normalizeTagName(name)
    if (next) store.renameTag(tag.id, next)
    else setName(tag.name)
    return true
  }

  return (
    <Popover label={`標籤「${tag.name}」`} anchor={anchor} placement="below" onClose={close} sheetTitle="標籤" className="w-75">
      <div className="px-3 pt-3 pb-1">
        <TagNameInput
          ref={input}
          value={name}
          aria-invalid={rejected}
          className="box-border h-9 w-full rounded-lg border border-line bg-white px-3 font-family-inherit text-14 text-ink outline-none focus:border-accent aria-invalid:border-danger mobile:h-11 mobile:text-16"
          onChange={(next) => {
            setName(next)
            setRejected(rejected && hasInnerSpace(next))
          }}
          onSubmit={() => rename() && close()}
          onBlur={() => !closed.current && rename()}
        />
        {rejected && (
          <p role="alert" className="m-0 pt-1.5 text-13 text-danger">
            {SPACE_ERROR}
          </p>
        )}
      </div>
      <ColorSwatches
        noDefault
        value={tag.color}
        presets={palette.dark}
        fallback={tag.color}
        onPreview={onPreview}
        onChange={(color) => {
          onPreview(null)
          if (color) store.recolorTag(tag.id, color)
        }}
      />
      <div className="border-t border-t-line p-1">
        <button
          type="button"
          className="flex min-h-10 w-full cursor-pointer items-center gap-2.75 rounded-lg border-none bg-transparent px-3 text-left font-family-inherit text-14 text-danger hover:bg-hover mobile:min-h-11"
          onClick={() => {
            close()
            onDelete()
          }}
        >
          <Icon name="delete" size={18} />
          刪除標籤
        </button>
      </div>
    </Popover>
  )
}
