import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { KeyboardEvent } from 'react'
import { contentEquals, normalizeContent } from '../core/content'
import type { Segment } from '../core/model'
import { comboFromEvent, matchAction } from '../core/shortcuts'
import type { EditorStore } from '../store/editorStore'
import { currentCanvas, currentFile } from '../store/editorStore'
import { contentToHtml } from './contentDom'
import type { ContentEditorActions, LinkTarget, SaveImage } from './contentEditor'
import { createActions, hydrateImages, padImages, skipPadding } from './contentEditor'
import { formulaToText, textToFormula } from '../core/plainTextFormula'
import type { LoadImage } from './imageUrl'
import { LinkDialog } from './LinkDialog'
import { useShortcutStore } from './shortcutKeys'
import { useAnimationStore } from './animationContext'
import { formatLink } from '../core/linkSyntax'

interface Props {
  /** 目前保存的備註；在編輯器以外改變時（例如面板在最後加入公式）重新載入 */
  note: Segment[]
  store: EditorStore
  loadImage: LoadImage
  saveImage: SaveImage
  /** 保存備註（內容沒變時由 store 略過，不算一步）；以掛載時的為準，切換目標時重新掛載 */
  onSave: (note: Segment[]) => void
  /** 輸入時收到目前的內容（顯示渲染結果用） */
  onDraft: (note: Segment[]) => void
  /** 按 Esc：保存並關閉面板 */
  onEscape: () => void
  /** 供工具列操作（行內格式、插入公式與圖片等） */
  actionsRef: { current: ContentEditorActions | null }
}

/** 備註編輯器：以原始語法編輯；失去焦點、按「結束編輯」或卸載時保存；按鍵依快捷鍵設定的「編輯中」情境 */
export function NoteEditor({ note, store, loadImage, saveImage, onSave, onDraft, onEscape, actionsRef }: Props) {
  const shortcuts = useShortcutStore()
  const animation = useAnimationStore()
  const ref = useRef<HTMLDivElement>(null)
  const initial = useRef({ note, loadImage })
  const [link, setLink] = useState<LinkTarget | null>(null)
  const [actions] = useState(() =>
    createActions(
      onSave,
      false,
      store,
      loadImage,
      saveImage,
      (draft) => onDraft(textToFormula(draft)),
      setLink,
    ),
  )

  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    actionsRef.current = actions
    const { note: content, loadImage: load } = initial.current
    el.innerHTML = contentToHtml(formulaToText(content), { filler: true })
    hydrateImages(el, load)
    padImages(el)
    const detach = actions.attach(el)
    document.addEventListener('selectionchange', actions.saveSelection)
    return () => {
      detach()
      document.removeEventListener('selectionchange', actions.saveSelection)
      if (actionsRef.current === actions) actionsRef.current = null
      actions.commit()
    }
  }, [actions, actionsRef])

  /** 備註在編輯器以外改變（例如面板加入公式、復原）時重新載入 */
  useEffect(() => {
    if (!contentEquals(normalizeContent(note), normalizeContent(actions.content()))) actions.reset(note)
  }, [note, actions])

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.nativeEvent.isComposing || link) return
    if (!e.shiftKey) skipPadding(e.key)
    if (e.key === 'Escape') {
      // 只關閉備註面板，不讓其他面板也收到 Esc
      e.preventDefault()
      e.stopPropagation()
      actions.commit()
      onEscape()
      return
    }
    const action = matchAction(shortcuts.getState(), 'editing', comboFromEvent(e.nativeEvent))
    if (action || e.key === 'Enter' || e.key === 'Tab') e.preventDefault()
    switch (action) {
      case 'finishEditing':
        if (actions.commit()) ref.current?.blur()
        break
      case 'newLine':
        actions.newLine(animation.getState().autoNumber.note)
        break
      case 'indent':
      case 'outdent':
        actions.indent(action)
        break
      case 'insertLink':
        actions.openLink()
        break
    }
  }

  return (
    <>
      <div
        ref={ref}
        role="textbox"
        aria-multiline="true"
        aria-label="備註內容"
        className="mind-note-editor box-border min-h-full w-full cursor-text px-4 py-3 text-left text-14 leading-6 whitespace-pre-wrap text-ink outline-none select-text mobile:text-16 [overflow-wrap:anywhere]"
        contentEditable
        suppressContentEditableWarning
        spellCheck={false}
        onInput={actions.update}
        onKeyDown={onKeyDown}
        onPaste={(e) => {
          e.preventDefault()
          actions.paste(e.clipboardData)
        }}
        onCopy={(e) => {
          e.preventDefault()
          actions.copy(e.clipboardData, false)
        }}
        onCut={(e) => {
          e.preventDefault()
          actions.copy(e.clipboardData, true)
        }}
        onDrop={(e) => e.preventDefault()}
        onBlur={() => actions.commit()}
      />
      {link && (
        <LinkDialog
          label={link.label}
          url={link.url}
          editing={link.editing}
          canvases={currentFile(store.getState()).canvases}
          currentCanvasId={currentCanvas(store.getState()).id}
          onSubmit={(label, url) => actions.closeLink(link, formatLink(label, url))}
          onRemove={() => actions.closeLink(link, link.rawLabel, true)}
          onCancel={() => actions.closeLink(link)}
        />
      )}
    </>
  )
}
