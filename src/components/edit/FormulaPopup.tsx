import { useEffect, useRef, useState } from 'react'
import type { InputEditor } from '../editorBridge'
import { renderFormula } from '../formula'
import type { LatexInputHandle } from '../LatexInput'
import { LatexInput } from '../LatexInput'
import { LatexPalette } from '../LatexPalette'
import { useShortcutKeys, withKey } from '../shortcutKeys'
import { panelButton } from '../ui'

/** 公式小視窗：輸入 LaTeX 後插入在游標位置 */
export function FormulaPopup({ target, onClose }: { target: () => InputEditor | null; onClose: () => void }) {
  const keys = useShortcutKeys()
  const [latex, setLatex] = useState('')
  /** 插入區塊公式（$$...$$）；每次開啟預設為行內 */
  const [display, setDisplay] = useState(false)
  const latexInput = useRef<LatexInputHandle>(null)

  useEffect(() => {
    // 等節點或面板的編輯器取得焦點後，再把焦點移到 LaTeX 輸入框
    const timer = window.setTimeout(() => latexInput.current?.focus())
    return () => window.clearTimeout(timer)
  }, [])

  const close = () => {
    onClose()
    target()?.focus?.()
  }
  const insert = () => {
    const value = latex.trim()
    if (!value) return
    onClose()
    target()?.insertContent?.([display ? { type: 'formula', latex: value, display: true } : { type: 'formula', latex: value }])
  }

  return (
    <div className="absolute right-2 bottom-full left-2 z-21 flex flex-col gap-2 rounded-md border border-line bg-white p-3 shadow-panel">
      <div role="group" aria-label="公式類型" title={withKey('切換行內／區塊', keys, 'toggleFormulaDisplay')} className="flex self-start rounded-md border border-line p-0.5">
        {[
          { value: false, label: '行內' },
          { value: true, label: '區塊' },
        ].map((option) => (
          <button
            key={option.label}
            type="button"
            aria-pressed={display === option.value}
            className="cursor-pointer rounded-sm border-none bg-transparent px-2.5 py-1 font-inherit text-13 text-muted aria-pressed:bg-accent-soft aria-pressed:text-accent-strong mobile:px-3.5 mobile:py-1.5 mobile:text-14"
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => {
              setDisplay(option.value)
              latexInput.current?.focus()
            }}
          >
            {option.label}
          </button>
        ))}
      </div>
      <LatexPalette onInsert={(command) => latexInput.current?.insert(command)} />
      <LatexInput
        ref={latexInput}
        value={latex}
        onChange={setLatex}
        onEscape={close}
        onAction={(action) => {
          if (action === 'addFormula') insert()
          else if (action === 'toggleFormulaDisplay') setDisplay((value) => !value)
        }}
      />
      <div
        className="max-h-32 min-h-8 overflow-auto rounded-sm border border-dashed border-line-soft p-1 [&_.katex-display]:m-0"
        dangerouslySetInnerHTML={{ __html: latex.trim() ? renderFormula(latex.trim(), display) : '' }}
      />
      <div className="flex justify-end gap-1.5">
        <button type="button" className={panelButton} onMouseDown={(e) => e.preventDefault()} onClick={close}>
          取消
        </button>
        <button
          type="button"
          className={panelButton}
          title={withKey('插入在游標位置', keys, 'addFormula')}
          disabled={!latex.trim()}
          onMouseDown={(e) => e.preventDefault()}
          onClick={insert}
        >
          插入
        </button>
      </div>
    </div>
  )
}
