import { useEffect, useRef, useState } from 'react'
import type { TextAlign } from '../core/model'
import type { NoteConvertMode } from '../core/noteLines'
import type { ShortcutAction } from '../core/shortcuts'
import { comboFromEvent, matchAction } from '../core/shortcuts'
import type { SaveImage } from './contentEditor'
import type { InputEditor } from './editorBridge'
import { subscribeFormulaRequest } from './editorBridge'
import { renderFormula } from './formula'
import type { IconName } from './Icon'
import { Icon } from './Icon'
import { storeImage } from './imageFile'
import { INLINE_FORMATS } from './inlineFormats'
import { useShortcutKeys, withKey } from './shortcutKeys'
import { showToast } from './toast'
import { panelButton } from './ui'

interface Props {
  /** 編輯中的上一步、下一步；只在手機顯示（桌面使用頂端列的按鈕） */
  history?: { undo: boolean; redo: boolean; move: (direction: 'undo' | 'redo') => void }
  /** 工具列作用的編輯器（按下時才取得，例如最後取得焦點的編輯器） */
  target: () => InputEditor | null
  saveImage: SaveImage
  /** 顯示「樣式」按鈕（備註沒有） */
  style?: { open: boolean; onToggle: () => void }
  /** 顯示對齊按鈕：value 為目前的對齊（undefined 為預設置中）；備註沒有 */
  align?: { value: TextAlign | undefined; onChange: (align: TextAlign) => void }
  /** 接收頂端列「公式」的開啟要求（節點編輯面板） */
  formulaRequests?: boolean
  /** 手機顯示「刪除節點」：結束編輯並刪除編輯中的節點（節點編輯面板） */
  onDeleteNode?: () => void
}

const ALIGNS: { icon: IconName; label: string; value: TextAlign; action: ShortcutAction }[] = [
  { icon: 'alignLeft', label: '靠左', value: 'left', action: 'alignLeft' },
  { icon: 'alignCenter', label: '置中', value: 'center', action: 'alignCenter' },
  { icon: 'alignRight', label: '靠右', value: 'right', action: 'alignRight' },
]

const NOTE_CONVERTS: { icon: IconName; label: string; action: ShortcutAction; mode: NoteConvertMode }[] = [
  { icon: 'noteBelow', label: '以下轉為備註', action: 'convertNoteBelow', mode: 'below' },
  { icon: 'noteParagraph', label: '段落轉為備註', action: 'convertNoteParagraph', mode: 'paragraph' },
  { icon: 'noteLine', label: '該行轉為備註', action: 'convertNoteLine', mode: 'line' },
]

const iconButton =
  'flex size-8 mobile:size-10 flex-none cursor-pointer items-center justify-center rounded-md border-none bg-transparent p-0 text-icon hover:enabled:bg-hover disabled:cursor-default disabled:text-faint aria-pressed:bg-accent-soft aria-pressed:text-accent-strong'

const divider = <span className="mx-1 h-4.5 w-px flex-none bg-line" />

/** 編輯面板的工具列：行內格式、對齊、縮排、連結、公式、圖片、轉為表格、轉為備註、樣式；插入的內容放在游標位置 */
export function EditToolbar({ target, saveImage, style, align, formulaRequests = false, onDeleteNode, history }: Props) {
  const keys = useShortcutKeys()
  const fileInput = useRef<HTMLInputElement>(null)
  const [formulaOpen, setFormulaOpen] = useState(false)
  const [latex, setLatex] = useState('')
  /** 公式小視窗插入區塊公式（$$...$$）；每次開啟預設為行內 */
  const [display, setDisplay] = useState(false)
  const textarea = useRef<HTMLTextAreaElement>(null)

  useEffect(() => {
    if (!formulaRequests) return
    return subscribeFormulaRequest(() => {
      setFormulaOpen(true)
      setDisplay(false)
      // 等節點或面板的編輯器取得焦點後，再把焦點移到 LaTeX 輸入框
      window.setTimeout(() => textarea.current?.focus())
    })
  }, [formulaRequests])

  const button = (icon: IconName, label: string, title: string, run: () => void, pressed?: boolean, disabled = false) => (
    <button
      key={label}
      type="button"
      aria-label={label}
      title={title}
      aria-pressed={pressed}
      disabled={disabled}
      className={iconButton}
      onMouseDown={(e) => e.preventDefault()}
      onClick={run}
    >
      <Icon name={icon} size={17} />
    </button>
  )

  const toggleFormula = () => {
    setFormulaOpen((open) => !open)
    setDisplay(false)
  }
  const closeFormula = () => {
    setFormulaOpen(false)
    setLatex('')
    setDisplay(false)
    target()?.focus?.()
  }
  const insertFormula = () => {
    const value = latex.trim()
    if (!value) return
    setFormulaOpen(false)
    setLatex('')
    setDisplay(false)
    target()?.insertContent?.([display ? { type: 'formula', latex: value, display: true } : { type: 'formula', latex: value }])
  }
  const pickImage = () => {
    const file = fileInput.current?.files?.[0]
    if (fileInput.current) fileInput.current.value = ''
    if (!file) return
    storeImage(saveImage, file).then(
      (image) => target()?.insertContent?.([image]),
      () => showToast('無法加入圖片，請換一張圖片再試一次。'),
    )
  }

  return (
    <div className="relative flex-none border-b border-b-divider mobile:order-last mobile:border-t mobile:border-b-0 mobile:border-t-divider">
      <div role="toolbar" aria-label="編輯工具" className="flex flex-wrap items-center gap-0.5 px-2 py-1 mobile:flex-nowrap mobile:overflow-x-auto mobile:pb-[calc(--spacing(1)+env(safe-area-inset-bottom))]">
        {history && (
          <span className="hidden flex-none items-center gap-0.5 mobile:flex">
            {button('undo', '上一步', withKey('上一步', keys, 'editUndo'), () => history.move('undo'), undefined, !history.undo)}
            {button('redo', '下一步', withKey('下一步', keys, 'editRedo'), () => history.move('redo'), undefined, !history.redo)}
            {divider}
          </span>
        )}
        {INLINE_FORMATS.map(({ action, icon, label, marker }) => button(icon, label, withKey(label, keys, action), () => target()?.wrap?.(marker)))}
        {button('codeBlock', '程式碼區塊', withKey('程式碼區塊', keys, 'codeBlock'), () => target()?.insertCodeBlock?.())}
        {align && (
          <>
            {divider}
            {ALIGNS.map(({ icon, label, value, action }) =>
              button(icon, label, withKey(label, keys, action), () => align.onChange(value), (align.value ?? 'center') === value),
            )}
          </>
        )}
        {divider}
        {button('indent', '增加縮排', withKey('增加行首縮排', keys, 'indent'), () => target()?.indent('indent'))}
        {button('outdent', '減少縮排', withKey('減少行首縮排', keys, 'outdent'), () => target()?.indent('outdent'))}
        {divider}
        {button('link', '連結', withKey('插入連結', keys, 'insertLink'), () => target()?.openLink())}
        {button('formula', '公式', '插入公式', toggleFormula, formulaOpen)}
        <button
          type="button"
          aria-label="圖片"
          title="插入圖片"
          className={iconButton}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => fileInput.current?.click()}
        >
          <Icon name="image" size={17} />
        </button>
        {button('table', '轉為表格', withKey('選取的文字轉為表格', keys, 'convertTable'), () => target()?.convertTable?.())}
        {divider}
        {NOTE_CONVERTS.map(({ icon, label, action, mode }) =>
          button(icon, label, withKey(label, keys, action), () => target()?.convertNote?.(mode)),
        )}
        {style && (
          <>
            {divider}
            {button('style', '樣式', withKey(style.open ? '收合節點樣式' : '展開節點樣式', keys, 'toggleNodeStyle'), style.onToggle, style.open)}
          </>
        )}
        {onDeleteNode && (
          <span className="hidden items-center mobile:flex">
            {divider}
            {button('delete', '刪除節點', withKey('刪除節點', keys, 'editDeleteNode'), onDeleteNode)}
          </span>
        )}
        <input ref={fileInput} type="file" accept="image/*" hidden onChange={pickImage} />
      </div>
      {formulaOpen && (
        <div className="absolute top-full right-2 left-2 z-21 mobile:top-auto mobile:bottom-full flex flex-col gap-2 rounded-md border border-line bg-white p-3 shadow-panel">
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
                  textarea.current?.focus()
                }}
              >
                {option.label}
              </button>
            ))}
          </div>
          <textarea
            ref={textarea}
            aria-label="LaTeX"
            autoFocus
            className="box-border min-h-14 w-full resize-y rounded-sm border border-line px-2 py-1.5 font-mono text-14"
            value={latex}
            placeholder="輸入 LaTeX，例如 \frac{a}{b}"
            spellCheck={false}
            autoCapitalize="off"
            autoCorrect="off"
            onChange={(e) => setLatex(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                e.preventDefault()
                e.stopPropagation()
                closeFormula()
                return
              }
              const action = matchAction(keys, 'formula', comboFromEvent(e.nativeEvent))
              if (action === 'addFormula') {
                e.preventDefault()
                insertFormula()
              } else if (action === 'toggleFormulaDisplay') {
                e.preventDefault()
                setDisplay((value) => !value)
              }
            }}
          />
          <div
            className="max-h-32 min-h-8 overflow-auto rounded-sm border border-dashed border-line-soft p-1 [&_.katex-display]:m-0"
            dangerouslySetInnerHTML={{ __html: latex.trim() ? renderFormula(latex.trim(), display) : '' }}
          />
          <div className="flex justify-end gap-1.5">
            <button type="button" className={panelButton} onMouseDown={(e) => e.preventDefault()} onClick={closeFormula}>
              取消
            </button>
            <button
              type="button"
              className={panelButton}
              title={withKey('插入在游標位置', keys, 'addFormula')}
              disabled={!latex.trim()}
              onMouseDown={(e) => e.preventDefault()}
              onClick={insertFormula}
            >
              插入
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
