import { useEffect, useLayoutEffect, useRef } from 'react'
import type { LatexCategory } from '../../core/latexCommands'
import { LATEX_CATEGORY_LABELS, LATEX_COMMANDS } from '../../core/latexCommands'
import { inputEditor, registerEscapeLayer } from '../editorBridge'
import { previewTextSize, renderFormula } from '../formula'

/** 展開的公式符號（電腦在功能列下方，手機在上方）：點一下插入到游標處，可以連續插入；電腦排成多列，手機排成一列左右滑動 */
export function SymbolStrip({ category, onClose }: { category: LatexCategory; onClose: () => void }) {
  const close = useRef(onClose)
  useLayoutEffect(() => {
    close.current = onClose
  })
  useEffect(() => registerEscapeLayer(() => close.current()), [])
  return (
    <div
      role="group"
      aria-label={LATEX_CATEGORY_LABELS[category]}
      className="flex max-h-40 flex-none flex-wrap gap-1.5 overflow-auto border-b border-b-line bg-tile px-2.5 py-2 mobile:flex-nowrap mobile:border-t mobile:border-b-0 mobile:border-t-line mobile:[scrollbar-width:none]"
    >
      {LATEX_COMMANDS.filter((command) => command.category === category).map((command) => (
        <button
          key={command.name}
          type="button"
          title={command.name}
          aria-label={command.description}
          className="flex h-9.5 min-w-10.5 flex-none cursor-pointer items-center justify-center overflow-hidden rounded-lg border border-line bg-white px-1.5 text-ink hover:bg-hover"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => inputEditor()?.insertLatex?.(command)}
        >
          <span className={previewTextSize(command.name)} dangerouslySetInnerHTML={{ __html: renderFormula(command.preview) }} />
        </button>
      ))}
    </div>
  )
}
