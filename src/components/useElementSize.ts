import { useCallback, useState } from 'react'

export interface ElementSize {
  width: number
  height: number
}

/** 元素的大小；ref 交給要量的元素，元素移除後為 null */
export function useElementSize() {
  const [size, setSize] = useState<ElementSize | null>(null)
  const ref = useCallback((el: HTMLElement | null) => {
    if (!el) return
    const observer = new ResizeObserver(() => setSize({ width: el.offsetWidth, height: el.offsetHeight }))
    observer.observe(el)
    return () => {
      observer.disconnect()
      setSize(null)
    }
  }, [])
  return [ref, size] as const
}
