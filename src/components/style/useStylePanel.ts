import { useState } from 'react'
import type { StylePanelPosition } from '../../storage/stylePanelPosition'
import { createStylePanelPositionStorage } from '../../storage/stylePanelPosition'
import type { StyleGroup } from './styleItems'

const positionStorage = createStylePanelPositionStorage()

/** 樣式面板調整的對象：節點（或線）本身、它的備註 */
export type StyleTarget = 'item' | 'note'

/** 樣式面板的狀態；放在面板外，換位置或重新開啟時保留選過的分組 */
export interface StylePanelView {
  position: StylePanelPosition
  setPosition: (position: StylePanelPosition) => void
  group: StyleGroup
  setGroup: (group: StyleGroup) => void
  target: StyleTarget
  setTarget: (target: StyleTarget) => void
}

export function useStylePanel(): StylePanelView {
  const [position, setPosition] = useState(() => positionStorage.get())
  const [group, setGroup] = useState<StyleGroup>('text')
  const [target, setTarget] = useState<StyleTarget>('item')
  return {
    position,
    setPosition: (next) => {
      positionStorage.set(next)
      setPosition(next)
    },
    group,
    setGroup,
    target,
    setTarget,
  }
}
