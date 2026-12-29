import { useState } from 'react'
import type { LatexCategory, LatexCommand } from '../core/latexCommands'
import { LATEX_CATEGORIES, LATEX_CATEGORY_LABELS, LATEX_COMMANDS } from '../core/latexCommands'
import { renderFormula } from './formula'

/** 公式小視窗的按鈕面板：依類別分頁籤，按一下插入範本；按下時焦點留在 LaTeX 輸入框 */
export function LatexPalette({ onInsert }: { onInsert: (command: LatexCommand) => void }) {
  const [category, setCategory] = useState<LatexCategory>(LATEX_CATEGORIES[0])
  return (
    <div className="rounded-sm border border-line" onMouseDown={(e) => e.preventDefault()}>
      <div role="tablist" aria-label="公式按鈕類別" className="flex gap-0.5 overflow-x-auto border-b border-b-line-soft p-1">
        {LATEX_CATEGORIES.map((value) => (
          <button
            key={value}
            type="button"
            role="tab"
            aria-selected={category === value}
            className="flex-none cursor-pointer rounded-sm border-none bg-transparent px-2 py-1 font-family-inherit text-12 whitespace-nowrap text-muted hover:bg-hover aria-selected:bg-accent-soft aria-selected:text-accent-strong mobile:min-h-9 mobile:px-3 mobile:text-13"
            onClick={() => setCategory(value)}
          >
            {LATEX_CATEGORY_LABELS[value]}
          </button>
        ))}
      </div>
      {/* 桌面換行、超過高度時上下捲動；手機排成一列左右捲動 */}
      <div
        key={category}
        role="tabpanel"
        aria-label={LATEX_CATEGORY_LABELS[category]}
        className="flex max-h-32 flex-wrap gap-0.5 overflow-y-auto p-1 mobile:flex-nowrap mobile:overflow-x-auto"
      >
        {LATEX_COMMANDS.filter((command) => command.category === category).map((command) => (
          <button
            key={command.name}
            type="button"
            title={command.name}
            aria-label={command.description}
            className="flex h-9 min-w-9 flex-none cursor-pointer items-center justify-center rounded-sm border-none bg-transparent px-1.5 text-12 text-ink hover:bg-hover mobile:h-11 mobile:min-w-11"
            onClick={() => onInsert(command)}
          >
            <span dangerouslySetInnerHTML={{ __html: renderFormula(command.preview) }} />
          </button>
        ))}
      </div>
    </div>
  )
}
