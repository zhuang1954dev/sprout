import { useEffect, useMemo, useState } from 'react'
import type { Measure, Size } from '../core/layout'
import type { MindNode } from '../core/model'
import { resolveNoteStyle } from '../core/note'
import { isNoteShown } from '../core/noteDisplay'
import type { NoteTypeSettings } from '../core/noteTypes'
import type { StyledTag } from './nodeAppearance'
import { clearMeasureCache, measureNoteBox, nodeFrame } from './nodeAppearance'
import { loadFormulaFonts } from './formula'

const createMeasure = () => (node: MindNode, tags: readonly StyledTag[], note?: Size) => nodeFrame(node, tags, node.content, true, note)

/**
 * 回傳節點量測函式（含標籤膠囊、節點外標籤佔的空間與節點內展開的備註框）；
 * 字型載入完成、節點的標籤（tagsOfNode）或備註類型設定改變時換成新的函式，讓版面重新量測
 */
export function useNodeMeasure(tagsOfNode: (node: MindNode) => readonly StyledTag[], noteTypes: NoteTypeSettings): Measure {
  const [measure, setMeasure] = useState(createMeasure)
  useEffect(() => {
    let active = true
    const fonts = document.fonts
    const onLoaded = () => {
      clearMeasureCache()
      setMeasure(createMeasure)
    }
    // 不是每個瀏覽器都會在字型載入後送出 loadingdone，公式字型由程式載入，完成後重新量測
    void loadFormulaFonts().then(() => active && onLoaded())
    fonts?.addEventListener('loadingdone', onLoaded)
    return () => {
      active = false
      fonts?.removeEventListener('loadingdone', onLoaded)
    }
  }, [])
  return useMemo(
    () => (node: MindNode) => {
      const note = node.note && isNoteShown(node) ? measureNoteBox(node.note, resolveNoteStyle(node, noteTypes)) : undefined
      const frame = measure(node, tagsOfNode(node), note)
      return { ...frame.size, margin: frame.margin }
    },
    [measure, tagsOfNode, noteTypes],
  )
}
