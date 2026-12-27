import { useEffect, useState } from 'react'
import type { Size } from '../core/layout'

/** 瀏覽器視窗的可見大小；虛擬鍵盤跳出時不含鍵盤 */
const measure = (): Size => ({ width: window.innerWidth, height: Math.min(window.innerHeight, window.visualViewport?.height ?? Infinity) })

export function useViewSize(): Size {
  const [size, setSize] = useState(measure)
  useEffect(() => {
    const update = () => setSize(measure())
    const visual = window.visualViewport
    window.addEventListener('resize', update)
    visual?.addEventListener('resize', update)
    return () => {
      window.removeEventListener('resize', update)
      visual?.removeEventListener('resize', update)
    }
  }, [])
  return size
}
