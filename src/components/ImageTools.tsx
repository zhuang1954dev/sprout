import { useState } from 'react'
import { MAX_IMAGE_WIDTH, MIN_IMAGE_WIDTH } from '../core/content'
import type { ImageSegment } from '../core/model'
import type { IconName } from './Icon'
import { Icon } from './Icon'

interface Props {
  image: ImageSegment
  onResize: (width: number) => void
  onPreview: () => void
  onDelete: () => void
  onClose: () => void
}

/** 渲染結果中點圖片後出現在內容下方，不蓋住內容：寬度滑桿（放開時套用）、預覽、刪除 */
export function ImageTools({ image, onResize, onPreview, onDelete, onClose }: Props) {
  const [width, setWidth] = useState(image.width)
  const [applied, setApplied] = useState(image.width)
  // 寬度在外部改變（套用、復原）時跟著更新
  if (applied !== image.width) {
    setApplied(image.width)
    setWidth(image.width)
  }
  const commit = () => {
    if (width !== image.width) onResize(width)
  }
  const keep = (e: { preventDefault: () => void }) => e.preventDefault()
  const action = (icon: IconName, label: string, run: () => void) => (
    <button
      type="button"
      className="flex h-8 flex-none cursor-pointer items-center gap-1.75 rounded-lg border-none bg-transparent px-2 font-family-inherit text-14 text-ink hover:bg-hover mobile:h-10"
      onMouseDown={keep}
      onClick={run}
    >
      <Icon name={icon} size={16} />
      {label}
    </button>
  )
  return (
    <div
      role="group"
      aria-label="調整圖片"
      className="flex h-13 flex-none items-center gap-1 border-t border-t-line bg-tile px-2.5"
    >
      <label className="mr-1 flex min-w-0 flex-1 items-center gap-2 text-13 text-subtle">
        <span className="w-20 flex-none whitespace-nowrap">寬度 {width}px</span>
        <input
          type="range"
          aria-label="圖片寬度"
          className="min-w-0 flex-1 accent-accent mobile:h-8"
          min={MIN_IMAGE_WIDTH}
          max={MAX_IMAGE_WIDTH}
          value={width}
          onChange={(e) => setWidth(Number(e.target.value))}
          onPointerUp={commit}
          onKeyUp={commit}
          onBlur={commit}
        />
      </label>
      {action('preview', '預覽', onPreview)}
      {action('delete', '刪除', onDelete)}
      <button
        type="button"
        aria-label="關閉圖片調整"
        className="flex size-8 flex-none cursor-pointer items-center justify-center rounded-md border-none bg-transparent p-0 text-icon hover:bg-hover mobile:size-10"
        onMouseDown={keep}
        onClick={onClose}
      >
        <Icon name="close" size={16} />
      </button>
    </div>
  )
}
