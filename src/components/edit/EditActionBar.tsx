import { useEffect, useRef } from 'react'
import type { ReactNode } from 'react'
import type { EditPlace } from '../../core/editPlace'
import type { LatexCategory } from '../../core/latexCommands'
import { LATEX_CATEGORIES, LATEX_CATEGORY_LABELS } from '../../core/latexCommands'
import type { EditingFormula } from '../../core/latexContext'
import type { NoteConvertMode } from '../../core/noteLines'
import { noteTypeOf } from '../../core/noteTypes'
import type { ShortcutAction } from '../../core/shortcuts'
import type { SaveImage } from '../contentEditor'
import { inputEditor } from '../editorBridge'
import { renderDraftFormula } from '../formula'
import { storeImage } from '../imageFile'
import { INLINE_FORMATS } from '../inlineFormats'
import { isMobile } from '../mobile'
import { useNoteTypes } from '../noteTypeContext'
import { runShortcutCommand, useShortcutCommand } from '../shortcutCommands'
import { useShortcutKeys, withKey } from '../shortcutKeys'
import { showToast } from '../toast'
import { OptionMenu } from './OptionMenu'
import { OptionStrip } from './OptionStrip'
import { PanelButton } from './PanelButton'
import type { PanelMenu } from './panelMenu'
import { SymbolStrip } from './SymbolStrip'
import type { PanelOption } from './useOptionKeys'

/** 編輯中的備註：類型與是否顯示在畫布上 */
export interface NoteControls {
  typeId: string | undefined
  shown: boolean
  onTypeChange: (typeId: string | undefined) => void
  onShownChange: (shown: boolean) => void
}

interface Props {
  place: EditPlace
  /** 游標在備註裡時的備註 */
  note?: NoteControls
  menu: PanelMenu
  /** 沒有時不能插入圖片（關聯線的標籤不保存圖片） */
  saveImage?: SaveImage
  /** 游標在公式裡時的公式 */
  formula: EditingFormula | null
  /** 看不到渲染結果：手機在公式裡時多一列預覽 */
  sourceOnly: boolean
  /** 目前沒有可以輸入的地方 */
  disabled: boolean
  /** 游標在剛插入的網址語法裡：手機多一個「下一格」 */
  inUrl: boolean
  /** 正在用「連結節點」選節點 */
  linking: boolean
  /** 功能列是否顯示；隱藏時快捷鍵仍有作用 */
  shown: boolean
  /** 手機固定在最右邊的按鈕（整張 Markdown 的「複製」） */
  pinned?: ReactNode
}

const NOTE_CONVERTS: { label: string; caption: string; mode: NoteConvertMode; action: ShortcutAction }[] = [
  { label: '以下轉為備註', caption: '到內容最後', mode: 'below', action: 'convertNoteBelow' },
  { label: '段落轉為備註', caption: '到空行為止', mode: 'paragraph', action: 'convertNoteParagraph' },
  { label: '該行轉為備註', caption: '只有選取的行', mode: 'line', action: 'convertNoteLine' },
]

/** 公式各分類按鈕的符號 */
const CATEGORY_SYMBOLS: Record<LatexCategory, string> = { structure: 'a/b', greek: 'α', operator: '±', relation: '≤', arrow: '→', font: 'A' }

const divider = <span className="mx-1 h-5 w-px flex-none bg-line" />
const switchTrack =
  'relative ml-1 h-4 w-7 flex-none rounded-full bg-faint after:absolute after:top-0.5 after:left-0.5 after:size-3 after:rounded-full after:bg-white after:transition-transform after:duration-(--motion-duration) after:delay-(--motion-delay) data-on:bg-accent data-on:after:translate-x-3 mobile:hidden'

/** 一列放得下的面板寬度為 600px，扣掉左右外框為 598px */
const ONE_ROW = 'min-[641px]:@min-[598px]:h-11.5 min-[641px]:@min-[598px]:flex-nowrap min-[641px]:@min-[598px]:content-center'

/** 編輯面板的功能列：依正在做的事（打字、選取文字、游標在備註或公式裡）換內容，高度不變。電腦在標題列下方，較窄時固定兩列，公式符號在下方展開、選單在按鈕正下方；手機在最下方一列，選項在上方展開 */
export function EditActionBar({ place, note, menu, saveImage, formula, sourceOnly, disabled, inUrl, linking, shown, pinned }: Props) {
  const keys = useShortcutKeys()
  const noteTypes = useNoteTypes()
  const fileInput = useRef<HTMLInputElement>(null)
  const toolbar = useRef<HTMLDivElement>(null)
  /** 隱藏功能列時高度為 0，選單對齊標題列的下緣 */
  const bar = useRef<HTMLDivElement>(null)
  // 「下一格」出現在最左邊，已經往右捲時捲回來
  useEffect(() => {
    if (inUrl) toolbar.current?.scrollTo({ left: 0 })
  }, [inUrl])
  useShortcutCommand('openConvertMenu', () => {
    if (place !== 'selection' || disabled) return false
    menu.toggle('convert')
  })
  useShortcutCommand('openNoteTypeMenu', () => {
    if (place !== 'note' || !note) return false
    menu.toggle('noteType')
  })

  useShortcutCommand('toggleFormulaDisplay', () => {
    if (!formula || disabled) return false
    inputEditor()?.setFormulaDisplay?.(!formula.display)
  })

  const pickImage = () => {
    const file = fileInput.current?.files?.[0]
    if (fileInput.current) fileInput.current.value = ''
    if (!file || !saveImage) return
    storeImage(saveImage, file).then(
      (image) => inputEditor()?.insertContent?.([image]),
      () => showToast('無法加入圖片，請換一張圖片再試一次。'),
    )
  }

  const links = (
    <>
      <PanelButton icon="link" label="網址" title={withKey('插入網址', keys, 'insertLink')} disabled={disabled} onClick={() => inputEditor()?.insertUrl?.()} />
      <PanelButton icon="map" label="連結節點" title={withKey('連結節點', keys, 'linkNode')} pressed={linking} disabled={disabled} onClick={() => runShortcutCommand('linkNode')} />
    </>
  )
  const inserts = (
    <>
      {links}
      <PanelButton icon="formula" label="公式" title="插入公式" disabled={disabled} onClick={() => inputEditor()?.insertFormula?.()} />
      {saveImage && <PanelButton icon="image" label="圖片" title="插入圖片" disabled={disabled} onClick={() => fileInput.current?.click()} />}
      <PanelButton icon="codeBlock" label="程式碼區塊" title={withKey('程式碼區塊', keys, 'codeBlock')} disabled={disabled} onClick={() => inputEditor()?.insertCodeBlock?.()} />
    </>
  )
  const type = noteTypeOf(noteTypes, note?.typeId)
  const rows = {
    typing: (
      <>
        {inserts}
        <PanelButton icon="note" label="備註" title={withKey('插入備註', keys, 'insertNote')} disabled={disabled} onClick={() => inputEditor()?.insertNote?.()} />
      </>
    ),
    selection: (
      <>
        {INLINE_FORMATS.map(({ action, icon, label, marker }) => (
          <PanelButton key={action} icon={icon} label={label} title={withKey(label, keys, action)} disabled={disabled} onClick={() => inputEditor()?.wrap?.(marker)} />
        ))}
        {links}
        <PanelButton icon="convert" label="轉為…" title={withKey('轉為…', keys, 'openConvertMenu')} expanded={menu.kind === 'convert'} disabled={disabled} onClick={() => menu.toggle('convert')} />
      </>
    ),
    note: (
      <>
        {note && (
          <>
            <PanelButton icon="note" label={type?.name ?? '無類型'} title={withKey('備註類型', keys, 'openNoteTypeMenu')} expanded={menu.kind === 'noteType'} onClick={() => menu.toggle('noteType')} />
            <PanelButton
              icon="preview"
              label="顯示備註"
              title={withKey(note.shown ? '隱藏備註' : '顯示備註', keys, 'toggleEditingNoteShown')}
              checked={note.shown}
              onClick={() => note.onShownChange(!note.shown)}
              extra={<span data-on={note.shown || undefined} className={switchTrack} />}
            />
            {divider}
          </>
        )}
        {inserts}
      </>
    ),
    formula: (
      <>
        {[
          { icon: 'formulaInline', label: '行內', display: false } as const,
          { icon: 'formulaBlock', label: '區塊', display: true } as const,
        ].map(({ icon, label, display }) => (
          <PanelButton
            key={label}
            icon={icon}
            label={label}
            title={withKey(display ? '區塊公式' : '行內公式', keys, 'toggleFormulaDisplay')}
            pressed={formula?.display === display}
            disabled={disabled}
            onClick={() => inputEditor()?.setFormulaDisplay?.(display)}
          />
        ))}
        {divider}
        {LATEX_CATEGORIES.map((category) => (
          <PanelButton
            key={category}
            icon={{ symbol: CATEGORY_SYMBOLS[category] }}
            label={LATEX_CATEGORY_LABELS[category]}
            expanded={menu.kind === category}
            plain
            disabled={disabled}
            onClick={() => menu.toggle(category)}
          />
        ))}
      </>
    ),
  }
  const options: { label: string; groups: PanelOption[][] } | null =
    menu.kind === 'convert'
      ? {
          label: '轉為',
          groups: [
            [
              { label: '表格', title: withKey('轉為表格', keys, 'convertTable'), run: () => inputEditor()?.convertTable?.() },
              { label: '程式碼區塊', title: withKey('程式碼區塊', keys, 'codeBlock'), run: () => inputEditor()?.insertCodeBlock?.() },
            ],
            NOTE_CONVERTS.map(({ label, caption, mode, action }) => ({
              label,
              caption,
              title: withKey(label, keys, action),
              run: () => inputEditor()?.convertNote?.(mode),
            })),
          ],
        }
      : menu.kind === 'noteType' && note
        ? {
            label: '備註類型',
            groups: [
              [{ id: undefined, name: '無類型' }, ...noteTypes.types].map(({ id, name }) => ({
                label: name,
                selected: id === type?.id,
                run: () => note.onTypeChange(id),
              })),
            ],
          }
        : null
  const symbols = LATEX_CATEGORIES.find((category) => category === menu.kind)

  return (
    <>
      <div ref={bar} className="flex-none mobile:order-last">
        {shown && (
          <div className="@container flex border-b border-b-line mobile:border-t mobile:border-b-0 mobile:border-t-line mobile:pb-[env(safe-area-inset-bottom)]">
            <div
              ref={toolbar}
              key={place}
              role="toolbar"
              aria-label="編輯工具"
              className={`box-border flex h-19 min-w-0 flex-1 flex-wrap content-start items-center gap-y-1 overflow-auto p-1 [scrollbar-width:none] mobile:h-14 mobile:flex-nowrap mobile:content-center mobile:py-0 ${ONE_ROW}`}
              onWheel={(e) => {
                // 滑鼠滾輪只有上下方向，放不下時以上下捲動左右移動
                if (e.deltaX === 0 && e.currentTarget.scrollWidth > e.currentTarget.clientWidth) e.currentTarget.scrollLeft += e.deltaY
              }}
            >
              {inUrl && (
                <span className="hidden flex-none mobile:flex">
                  <PanelButton icon="arrowRight" label="下一格" accent onClick={() => inputEditor()?.nextSlot?.()} />
                </span>
              )}
              {rows[place]}
              {place !== 'formula' && (
                <span className="hidden flex-none items-center mobile:flex">
                  {divider}
                  <PanelButton icon="indent" label="增加縮排" title={withKey('增加縮排', keys, 'indent')} disabled={disabled} onClick={() => inputEditor()?.indent('indent')} />
                  <PanelButton icon="outdent" label="減少縮排" title={withKey('減少縮排', keys, 'outdent')} disabled={disabled} onClick={() => inputEditor()?.indent('outdent')} />
                </span>
              )}
            </div>
            {pinned && <div className="my-1 hidden flex-none items-center border-l border-l-line px-1 mobile:flex">{pinned}</div>}
          </div>
        )}
      </div>
      {options &&
        (isMobile() ? (
          <OptionStrip key={menu.kind} {...options} onClose={menu.close} className="border-t border-t-line" />
        ) : (
          <OptionMenu key={menu.kind} label={options.label} options={options.groups.flat()} anchor={() => bar.current?.querySelector('[aria-expanded="true"]') ?? bar.current} onClose={menu.close} />
        ))}
      {symbols && <SymbolStrip key={symbols} category={symbols} onClose={menu.close} />}
      {formula && sourceOnly && (
        <div aria-label="公式預覽" className="hidden min-h-13 flex-none items-center gap-2.5 overflow-x-auto border-t border-t-line bg-note-line px-3.5 text-18 text-ink mobile:flex">
          <span className="flex-none text-12 text-subtle">預覽</span>
          <span className="[&_.katex-display]:m-0" dangerouslySetInnerHTML={{ __html: renderDraftFormula(formula.latex, formula.display) }} />
        </div>
      )}
      <input ref={fileInput} type="file" accept="image/*" hidden onChange={pickImage} />
    </>
  )
}
