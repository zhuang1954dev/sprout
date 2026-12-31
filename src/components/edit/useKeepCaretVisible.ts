import type { RefObject } from 'react'
import { useEffect } from 'react'

interface CaretEditor {
  text: () => string
  selection: () => [number, number]
  rectOf: (start: number, end: number) => DOMRect
  reveal: () => void
}

/** 編輯區變矮時（展開選項、點圖片、虛擬鍵盤跳出），原本看得到的游標或選取的文字維持看得到 */
export function useKeepCaretVisible(ref: RefObject<HTMLElement | null>, editor: CaretEditor) {
  useEffect(() => {
    const scroller = ref.current?.parentElement
    if (!scroller) return
    let height = scroller.clientHeight
    const observer = new ResizeObserver(() => {
      const before = height
      height = scroller.clientHeight
      if (height >= before) return
      const caret = editor.rectOf(...editor.selection())
      const top = scroller.getBoundingClientRect().top
      if (caret.bottom > top && caret.top < top + before) editor.reveal()
    })
    observer.observe(scroller)
    return () => observer.disconnect()
  }, [ref, editor])
}
