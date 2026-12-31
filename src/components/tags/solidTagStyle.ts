import type { CSSProperties } from 'react'
import { isLightColor } from '../../core/color'

/** 填滿標籤顏色的膠囊；淺色標籤用深色字與灰框 */
export function solidTagStyle(color: string): CSSProperties {
  const light = isLightColor(color)
  return { background: color, color: light ? 'var(--color-ink)' : 'var(--color-white)', borderColor: light ? 'var(--color-line)' : color }
}
