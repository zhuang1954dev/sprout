import { useEffect, useMemo, useState } from 'react'
import type { Measure, Size } from '../core/layout'
import type { MindNode } from '../core/model'
import { INDEPENDENT_NOTES } from '../core/features'
import { resolveNoteStyle } from '../core/note'
import { isNoteShown } from '../core/noteDisplay'
import type { NoteTypeSettings } from '../core/noteTypes'
import { styledNodeTags } from '../core/tags'
import type { TagSource } from '../core/tagTypes'
import type { StyledTag } from './nodeAppearance'
import { clearMeasureCache, measureNoteBox, nodeFrame } from './nodeAppearance'

const createMeasure = () => (node: MindNode, tags: readonly StyledTag[], note?: Size) => nodeFrame(node, tags, node.content, true, note)

/**
 * 回傳節點量測函式（含標籤膠囊、節點外標籤佔的空間與節點內展開的備註框）；
 * 字型載入完成、標籤清單或備註類型設定改變時換成新的函式，讓版面重新量測
 */
export function useNodeMeasure(tags: TagSource, noteTypes: NoteTypeSettings): Measure {
  const [measure, setMeasure] = useState(createMeasure)
  useEffect(() => {
    const fonts = document.fonts
    if (!fonts) return
    const onLoaded = () => {
      clearMeasureCache()
      setMeasure(createMeasure)
    }
    fonts.addEventListener('loadingdone', onLoaded)
    return () => fonts.removeEventListener('loadingdone', onLoaded)
  }, [])
  return useMemo(
    () => (node: MindNode) => {
      const note = INDEPENDENT_NOTES && node.note && isNoteShown(node, noteTypes) ? measureNoteBox(node.note, resolveNoteStyle(node, noteTypes)) : undefined
      const frame = measure(node, styledNodeTags(tags, node), note)
      return { ...frame.size, margin: frame.margin }
    },
    [measure, tags, noteTypes],
  )
}
