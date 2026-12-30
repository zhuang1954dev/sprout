import { useRef } from 'react'
import type { EditPlace } from '../../core/editPlace'
import type { NoteConvertMode } from '../../core/noteLines'
import { noteTypeOf } from '../../core/noteTypes'
import type { ShortcutAction } from '../../core/shortcuts'
import type { SaveImage } from '../contentEditor'
import { inputEditor } from '../editorBridge'
import { storeImage } from '../imageFile'
import { INLINE_FORMATS } from '../inlineFormats'
import { useNoteTypes } from '../noteTypeContext'
import { useShortcutCommand } from '../shortcutCommands'
import { useShortcutKeys, withKey } from '../shortcutKeys'
import { showToast } from '../toast'
import { OptionStrip } from './OptionStrip'
import { PanelButton } from './PanelButton'
import type { PanelMenu } from './panelMenu'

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
  formula: { open: boolean; onToggle: () => void }
  /** 目前沒有可以輸入的地方 */
  disabled: boolean
}

const NOTE_CONVERTS: { label: string; caption: string; mode: NoteConvertMode; action: ShortcutAction }[] = [
  { label: '以下轉為備註', caption: '到內容最後', mode: 'below', action: 'convertNoteBelow' },
  { label: '段落轉為備註', caption: '到空行為止', mode: 'paragraph', action: 'convertNoteParagraph' },
  { label: '該行轉為備註', caption: '只有選取的行', mode: 'line', action: 'convertNoteLine' },
]

const divider = <span className="mx-1 h-5 w-px flex-none bg-line" />
const switchTrack =
  'relative ml-1 h-4 w-7 flex-none rounded-full bg-faint after:absolute after:top-0.5 after:left-0.5 after:size-3 after:rounded-full after:bg-white after:transition-transform after:duration-(--motion-duration) after:delay-(--motion-delay) data-on:bg-accent data-on:after:translate-x-3 mobile:hidden'

/** 編輯面板底部那一列：依正在做的事（打字、選取文字、游標在備註裡）換內容，高度不變；選項在上方展開 */
export function EditActionBar({ place, note, menu, saveImage, formula, disabled }: Props) {
  const keys = useShortcutKeys()
  const noteTypes = useNoteTypes()
  const fileInput = useRef<HTMLInputElement>(null)
  useShortcutCommand('openConvertMenu', () => {
    if (place !== 'selection' || disabled) return false
    menu.toggle('convert', true)
  })
  useShortcutCommand('openNoteTypeMenu', () => {
    if (place !== 'note' || !note) return false
    menu.toggle('noteType', true)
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

  const link = <PanelButton icon="link" label="連結" title={withKey('插入連結', keys, 'insertLink')} disabled={disabled} onClick={() => inputEditor()?.openLink()} />
  const inserts = (
    <>
      {link}
      <PanelButton icon="formula" label="公式" title="插入公式" expanded={formula.open} disabled={disabled} onClick={formula.onToggle} />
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
        {link}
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
  }

  return (
    <>
      {menu.kind === 'convert' && (
        <OptionStrip
          key="convert"
          label="轉為"
          byKey={menu.byKey}
          onClose={menu.close}
          className="border-t border-t-line"
          groups={[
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
          ]}
        />
      )}
      {menu.kind === 'noteType' && note && (
        <OptionStrip
          key="noteType"
          label="備註類型"
          byKey={menu.byKey}
          onClose={menu.close}
          className="border-t border-t-line"
          groups={[
            [{ id: undefined, name: '無類型' }, ...noteTypes.types].map(({ id, name }) => ({
              label: name,
              selected: id === type?.id,
              run: () => note.onTypeChange(id),
            })),
          ]}
        />
      )}
      <div
        key={place}
        role="toolbar"
        aria-label="編輯工具"
        className="flex h-11.5 flex-none items-center gap-0.5 overflow-x-auto border-t border-t-line px-1 [scrollbar-width:none] mobile:box-content mobile:h-14 mobile:gap-0 mobile:pb-[env(safe-area-inset-bottom)]"
        onWheel={(e) => {
          // 滑鼠滾輪只有上下方向，放不下時以上下捲動左右移動
          if (e.deltaX === 0) e.currentTarget.scrollLeft += e.deltaY
        }}
      >
        {rows[place]}
        <span className="hidden flex-none items-center mobile:flex">
          {divider}
          <PanelButton icon="indent" label="增加縮排" title={withKey('增加縮排', keys, 'indent')} disabled={disabled} onClick={() => inputEditor()?.indent('indent')} />
          <PanelButton icon="outdent" label="減少縮排" title={withKey('減少縮排', keys, 'outdent')} disabled={disabled} onClick={() => inputEditor()?.indent('outdent')} />
        </span>
      </div>
      <input ref={fileInput} type="file" accept="image/*" hidden onChange={pickImage} />
    </>
  )
}
