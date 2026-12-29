import { useEffect, useLayoutEffect, useRef } from 'react'
import type { SyntheticEvent } from 'react'
import { createPortal } from 'react-dom'
import type { LatexCommand } from '../core/latexCommands'
import { renderFormula } from './formula'

const GAP = 4

interface Props {
  commands: LatexCommand[]
  selected: number
  /** 清單顯示在它的下方，放不下時在上方 */
  anchor: () => DOMRect | undefined
  onChoose: (command: LatexCommand) => void
}

/** 清單的最小寬度；畫面較窄時為畫面寬度 */
const MIN_WIDTH = 320

/** 位置跟著 anchor：下方放得下時在下方，否則在空間較大的一邊；不超出可見範圍（手機扣掉虛擬鍵盤） */
function place(list: HTMLElement, rect: DOMRect) {
  const top = window.visualViewport?.offsetTop ?? 0
  const bottom = top + (window.visualViewport?.height ?? window.innerHeight)
  const below = bottom - rect.bottom - GAP * 2
  const above = rect.top - top - GAP * 2
  const width = Math.min(Math.max(rect.width, MIN_WIDTH), window.innerWidth - GAP * 2)
  const left = Math.max(GAP, Math.min(rect.left, window.innerWidth - GAP - width))
  list.style.maxHeight = 'none'
  const down = list.offsetHeight <= below || below >= above
  Object.assign(list.style, {
    left: `${left}px`,
    width: `${width}px`,
    top: down ? `${rect.bottom + GAP}px` : 'auto',
    bottom: down ? 'auto' : `${window.innerHeight - rect.top + GAP}px`,
    maxHeight: `${down ? below : above}px`,
  })
}

const stop = (e: SyntheticEvent) => e.stopPropagation()

/** LaTeX 自動完成清單：每列為指令與預覽，旁邊顯示選到指令的渲染結果與說明；焦點留在輸入的地方 */
export function CompletionList({ commands, selected, anchor, onChoose }: Props) {
  const box = useRef<HTMLDivElement>(null)
  const getAnchor = useRef(anchor)
  const row = useRef<HTMLButtonElement>(null)
  const current = commands[selected]

  // 節點隨輸入變寬時位置也會改變，每次更新都重新對齊
  useLayoutEffect(() => {
    getAnchor.current = anchor
    const rect = anchor()
    if (box.current && rect) place(box.current, rect)
  })

  useEffect(() => {
    const update = () => {
      const rect = getAnchor.current()
      if (box.current && rect) place(box.current, rect)
    }
    const visual = window.visualViewport
    window.addEventListener('resize', update)
    window.addEventListener('scroll', update, true)
    visual?.addEventListener('resize', update)
    visual?.addEventListener('scroll', update)
    return () => {
      window.removeEventListener('resize', update)
      window.removeEventListener('scroll', update, true)
      visual?.removeEventListener('resize', update)
      visual?.removeEventListener('scroll', update)
    }
  }, [])

  useEffect(() => {
    row.current?.scrollIntoView({ block: 'nearest' })
  }, [current])

  return createPortal(
    <div
      ref={box}
      className="fixed z-30 box-border flex overflow-hidden rounded-md border border-line bg-white text-ink shadow-panel"
      // 清單在畫面最外層，但事件仍會傳到編輯器所在的畫布，在這裡擋下，避免拖動畫布或取消選取
      onPointerDown={stop}
      onPointerMove={stop}
      onPointerUp={stop}
      onMouseDown={(e) => {
        e.preventDefault()
        e.stopPropagation()
      }}
      onClick={stop}
      onDoubleClick={stop}
    >
      {/* 最多 12 列，超過時捲動 */}
      <div
        role="listbox"
        aria-label="LaTeX 自動完成"
        className="max-h-[calc(--spacing(7)*12)] min-w-0 flex-1 overflow-y-auto mobile:max-h-[calc(--spacing(10)*12)]"
      >
        {commands.map((command, index) => (
          <button
            key={command.name}
            ref={index === selected ? row : undefined}
            type="button"
            role="option"
            aria-selected={index === selected}
            tabIndex={-1}
            className="flex h-7 w-full cursor-pointer items-center gap-3 overflow-hidden border-none bg-transparent px-2 text-left hover:bg-hover aria-selected:bg-accent-soft mobile:h-10"
            onClick={() => onChoose(command)}
          >
            <span className="min-w-0 flex-1 truncate font-mono text-13">{command.name}</span>
            <span className="flex-none text-11" dangerouslySetInnerHTML={{ __html: renderFormula(command.preview) }} />
          </button>
        ))}
      </div>
      {current && (
        <div aria-label="指令說明" className="flex w-32 flex-none flex-col items-center gap-2 overflow-hidden border-l border-l-divider bg-surface p-2 text-center">
          <span className="text-16" dangerouslySetInnerHTML={{ __html: renderFormula(current.preview) }} />
          <span className="text-12 text-muted">{current.description}</span>
        </div>
      )}
    </div>,
    document.body,
  )
}
