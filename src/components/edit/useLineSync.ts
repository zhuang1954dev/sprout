import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { Anchor } from '../../core/lineSync'
import { lineAt, spanOf, yAt } from '../../core/lineSync'
import { caretLine, contentChildren, editorAnchors, endAnchor } from '../lineMeasure'

export interface Band {
  top: number
  height: number
}

interface Options {
  /** 打字區目前的文字（只有結果時沒有打字區可讀） */
  text: () => string
  /** 渲染結果中各行的位置 */
  resultAnchors: (scroller: HTMLElement, lines: string[]) => Anchor[]
  /** 內容改變時重新對齊 */
  content: unknown
}

const bandOf = (anchors: Anchor[], line: number): Band => {
  const { top, bottom } = spanOf(anchors, line)
  return { top, height: Math.max(0, bottom - top) }
}

/**
 * 打字區與結果的位置同步：捲動任一邊，另一邊捲到同一行；打字或移動游標時游標所在的行兩邊停在同一高度並標示；
 * 只有一邊時記住目前的行，另一邊出現時停在同一行
 */
export function useLineSync({ text, resultAnchors, content }: Options) {
  const [source, sourceRef] = useState<HTMLDivElement | null>(null)
  const [result, resultRef] = useState<HTMLDivElement | null>(null)
  const [bands, setBands] = useState<{ source: Band; result: Band | null } | null>(null)
  /** 目前捲到第幾行（可含小數） */
  const position = useRef(0)
  /** 由同步設定的捲動位置，收到它的 scroll 事件時不再反向同步 */
  const expected = useRef(new WeakMap<HTMLElement, number>())
  const latest = useRef({ text, resultAnchors })
  useLayoutEffect(() => {
    latest.current = { text, resultAnchors }
  })

  const [sync] = useState(() => {
    const editorOf = (pane: HTMLElement) => pane.querySelector<HTMLElement>('[role="textbox"]')
    const sourceAnchors = (pane: HTMLElement, editor: HTMLElement) => {
      const anchors = editorAnchors(pane, editor)
      return [...anchors, endAnchor(pane, anchors.length, editor)]
    }
    const anchorsOf = (pane: HTMLElement) => {
      const editor = editorOf(pane)
      if (editor) return sourceAnchors(pane, editor)
      const lines = latest.current.text().split('\n')
      return [{ line: 0, top: 0, bottom: 0 }, ...latest.current.resultAnchors(pane, lines), endAnchor(pane, lines.length)]
    }
    const scrollTo = (pane: HTMLElement, top: number) => {
      const before = pane.scrollTop
      pane.scrollTop = top
      if (pane.scrollTop !== before) expected.current.set(pane, pane.scrollTop)
    }
    return {
      onScroll(pane: HTMLElement, other: HTMLElement | null) {
        if (expected.current.get(pane) === pane.scrollTop) return
        expected.current.delete(pane)
        position.current = lineAt(anchorsOf(pane), pane.scrollTop)
        if (other) scrollTo(other, yAt(anchorsOf(other), position.current))
      },
      restore(pane: HTMLElement) {
        scrollTo(pane, yAt(anchorsOf(pane), position.current))
      },
      /** 游標在打字區時，結果中的同一行捲到同一高度；回傳是否已對齊 */
      follow(sourcePane: HTMLElement, resultPane: HTMLElement): boolean {
        const editor = editorOf(sourcePane)
        const line = editor && caretLine(editor)
        if (!editor || line === null) return false
        const from = sourceAnchors(sourcePane, editor)
        const to = anchorsOf(resultPane)
        const mine = bandOf(from, line)
        const theirs = bandOf(to, line)
        scrollTo(resultPane, theirs.top - (mine.top - sourcePane.scrollTop))
        position.current = lineAt(from, sourcePane.scrollTop)
        // 結果中沒有對應內容的行（空行）不標示
        setBands({ source: mine, result: to.some((anchor) => anchor.line === line) ? theirs : null })
        return true
      },
    }
  })

  useEffect(() => {
    const panes = [source, result].filter((pane) => pane !== null)
    const removers = panes.map((pane) => {
      const other = pane === source ? result : source
      const onScroll = () => sync.onScroll(pane, other)
      pane.addEventListener('scroll', onScroll)
      return () => pane.removeEventListener('scroll', onScroll)
    })
    return () => removers.forEach((remove) => remove())
  }, [source, result, sync])

  useEffect(() => {
    let frame = 0
    /** 有游標時對齊游標所在的行，否則停在目前的行 */
    const align = () => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        if (source && result && sync.follow(source, result)) return
        const pane = result ?? source
        if (pane) sync.restore(pane)
      })
    }
    const onSelection = () => {
      if (!source || !result || !source.contains(window.getSelection()?.focusNode ?? null)) return
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => sync.follow(source, result))
    }
    align()
    document.addEventListener('selectionchange', onSelection)
    // 圖片載入、面板大小改變時重新對齊
    const observer = new ResizeObserver(align)
    for (const pane of [source, result]) {
      if (!pane) continue
      observer.observe(pane)
      for (const child of contentChildren(pane)) observer.observe(child)
    }
    return () => {
      cancelAnimationFrame(frame)
      observer.disconnect()
      document.removeEventListener('selectionchange', onSelection)
    }
  }, [source, result, content, sync])

  return { sourceRef, resultRef, bands: source && result ? bands : null }
}
