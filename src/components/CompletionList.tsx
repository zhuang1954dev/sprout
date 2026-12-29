import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { CSSProperties } from 'react'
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

/** 位置跟著 anchor，不超出可見範圍（手機扣掉虛擬鍵盤） */
function place(rect: DOMRect): CSSProperties {
  const top = window.visualViewport?.offsetTop ?? 0
  const bottom = top + (window.visualViewport?.height ?? window.innerHeight)
  const below = bottom - rect.bottom - GAP * 2
  const above = rect.top - top - GAP * 2
  const side = { left: rect.left, width: rect.width }
  return below >= above
    ? { ...side, top: rect.bottom + GAP, maxHeight: below }
    : { ...side, bottom: window.innerHeight - rect.top + GAP, maxHeight: above }
}

/** LaTeX 自動完成清單：每列為指令與預覽，旁邊顯示選到指令的渲染結果與說明；焦點留在輸入的地方 */
export function CompletionList({ commands, selected, anchor, onChoose }: Props) {
  const [style, setStyle] = useState<CSSProperties>({ visibility: 'hidden' })
  const getAnchor = useRef(anchor)
  const row = useRef<HTMLButtonElement>(null)
  const current = commands[selected]

  useLayoutEffect(() => {
    getAnchor.current = anchor
  })

  useLayoutEffect(() => {
    const update = () => {
      const rect = getAnchor.current()
      if (rect) setStyle(place(rect))
    }
    update()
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
      className="fixed z-30 box-border flex overflow-hidden rounded-md border border-line bg-white text-ink shadow-panel"
      style={style}
      onMouseDown={(e) => e.preventDefault()}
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
