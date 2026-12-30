import { useRef, useState } from 'react'
import type { NoteConvertMode } from '../core/noteLines'
import type { ShortcutAction } from '../core/shortcuts'
import type { SaveImage } from './contentEditor'
import { FormulaPopup } from './edit/FormulaPopup'
import type { InputEditor } from './editorBridge'
import type { IconName } from './Icon'
import { Icon } from './Icon'
import { storeImage } from './imageFile'
import { INLINE_FORMATS } from './inlineFormats'
import { useShortcutKeys, withKey } from './shortcutKeys'
import { showToast } from './toast'

interface Props {
  /** 工具列作用的編輯器（按下時才取得） */
  target: () => InputEditor | null
  saveImage: SaveImage
}

const NOTE_CONVERTS: { icon: IconName; label: string; action: ShortcutAction; mode: NoteConvertMode }[] = [
  { icon: 'noteBelow', label: '以下轉為備註', action: 'convertNoteBelow', mode: 'below' },
  { icon: 'noteParagraph', label: '段落轉為備註', action: 'convertNoteParagraph', mode: 'paragraph' },
  { icon: 'noteLine', label: '該行轉為備註', action: 'convertNoteLine', mode: 'line' },
]

const iconButton =
  'flex size-8 mobile:size-10 flex-none cursor-pointer items-center justify-center rounded-md border-none bg-transparent p-0 text-icon hover:enabled:bg-hover disabled:cursor-default disabled:text-faint aria-pressed:bg-accent-soft aria-pressed:text-accent-strong'

const divider = <span className="mx-1 h-4.5 w-px flex-none bg-line" />

/** 備註面板的工具列：行內格式、縮排、連結、公式、圖片、轉為表格、轉為備註；插入的內容放在游標位置 */
export function EditToolbar({ target, saveImage }: Props) {
  const keys = useShortcutKeys()
  const fileInput = useRef<HTMLInputElement>(null)
  const [formulaOpen, setFormulaOpen] = useState(false)

  const button = (icon: IconName, label: string, title: string, run: () => void, pressed?: boolean) => (
    <button
      key={label}
      type="button"
      aria-label={label}
      title={title}
      aria-pressed={pressed}
      className={iconButton}
      onMouseDown={(e) => e.preventDefault()}
      onClick={run}
    >
      <Icon name={icon} size={17} />
    </button>
  )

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
        {INLINE_FORMATS.map(({ action, icon, label, marker }) => button(icon, label, withKey(label, keys, action), () => target()?.wrap?.(marker)))}
        {button('codeBlock', '程式碼區塊', withKey('程式碼區塊', keys, 'codeBlock'), () => target()?.insertCodeBlock?.())}
        {divider}
        {button('indent', '增加縮排', withKey('增加行首縮排', keys, 'indent'), () => target()?.indent('indent'))}
        {button('outdent', '減少縮排', withKey('減少行首縮排', keys, 'outdent'), () => target()?.indent('outdent'))}
        {divider}
        {button('link', '連結', withKey('插入連結', keys, 'insertLink'), () => target()?.openLink())}
        {button('formula', '公式', '插入公式', () => setFormulaOpen((open) => !open), formulaOpen)}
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
        <input ref={fileInput} type="file" accept="image/*" hidden onChange={pickImage} />
      </div>
      {formulaOpen && <FormulaPopup target={target} onClose={() => setFormulaOpen(false)} />}
    </div>
  )
}
