import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { KeyboardEvent, MouseEvent, ReactNode } from 'react'
import { contentEquals, normalizeContent, plainText, removeSegment, resizeImage } from '../core/content'
import { formatLink } from '../core/linkSyntax'
import type { LatexCommand } from '../core/latexCommands'
import type { Segment, TextAlign } from '../core/model'
import { latexRegion, withEditingFormula } from '../core/latexContext'
import { formulaToText, textToFormula } from '../core/plainTextFormula'
import { comboFromEvent, matchAction } from '../core/shortcuts'
import type { EditPanelMode } from '../storage/editPanelMode'
import type { EditorStore } from '../store/editorStore'
import { currentCanvas, currentFile } from '../store/editorStore'
import { useEditorState } from '../store/useEditor'
import { getAvailableActions } from '../store/availableActions'
import type { FileSession } from '../store/fileSession'
import { contentToHtml } from './contentDom'
import type { LinkTarget } from './contentEditor'
import { createActions, hydrateImages, listenNoteMarker, padImages, skipPadding } from './contentEditor'
import {
  changeDraft,
  commitEditing,
  NOTE_CONVERT_ACTIONS,
  currentDraft,
  escapeEditing,
  focusEditor,
  focusNodeEditor,
  publishDraft,
  registerEscapeLayer,
  registerFocusTarget,
  runEditingAction,
  moveEditing,
  subscribeDraft,
  subscribeRestore,
  toggleEditFocus,
} from './editorBridge'
import { clearFormulaHighlight, highlightFormulas } from './formulaHighlight'
import type { NoteControls } from './edit/EditActionBar'
import { EditActionBar } from './edit/EditActionBar'
import type { PanelPlacement } from './edit/EditHeader'
import { EditHeader } from './edit/EditHeader'
import { usePanelMenu } from './edit/panelMenu'
import { useEditPlace } from './edit/useEditPlace'
import { useKeepCaretVisible } from './edit/useKeepCaretVisible'
import { formulaView } from './contentDom'
import { renderDraftFormula } from './formula'
import { FormulaRendererProvider } from './formulaRenderer'
import { formatMarker } from './inlineFormats'
import { ImagePreview } from './ImagePreview'
import { ImageTools } from './ImageTools'
import { clickedImage } from './clickedImage'
import { contentTarget } from './latexTarget'
import { LinkDialog } from './LinkDialog'
import { isMobile } from './mobile'
import { usePanelMode } from './usePanelMode'
import { ContentWithNotes } from './ContentWithNotes'
import { useNoteTypes } from './noteTypeContext'
import { resolveNoteStyle } from '../core/note'
import { hasNoteLines, imageOrder, labelOf, splitNoteLines } from '../core/noteLines'
import { relationsOf } from '../core/relations'
import { useShortcutStore } from './shortcutKeys'
import { runShortcutCommand, useShortcutCommand } from './shortcutCommands'
import { useAnimationStore } from './animationContext'
import { useLatexAssist } from './useLatexAssist'
import { SidePanel } from './SidePanel'

interface Props {
  store: EditorStore
  session: FileSession
  /** 編輯中的節點內容（開啟時沒有編輯中的內容才使用） */
  content: Segment[]
  /** 手機標題列的「編輯／備註」切換 */
  tabs?: ReactNode
  /** 編輯關聯線標籤時為該線的 ID；沒有時編輯節點 */
  relationId?: string
  placement: PanelPlacement
  /** 開啟或關閉樣式面板 */
  onToggleStyle: () => void
}

/** 編輯面板：編輯節點或關聯線標籤時開啟（桌面固定在右、左、下、浮動或放大，手機全螢幕），和節點（線上的輸入框）即時同步；結束編輯時關閉 */
export function EditPanel({ store, session, content: initial, tabs, relationId, placement, onToggleStyle }: Props) {
  const ref = useRef<HTMLElement>(null)
  const [mode, saveMode] = usePanelMode()
  const [content, setContent] = useState(() => currentDraft() ?? initial)
  const state = useEditorState(store)
  const node = relationId === undefined && state.editingId ? currentCanvas(state).nodes[state.editingId] : undefined
  const relation = relationId === undefined ? undefined : relationsOf(currentCanvas(state))[relationId]
  const item = relation ?? node
  const { place, formula } = useEditPlace()

  useEffect(() => subscribeDraft((next) => setContent(next)), [])

  const setMode = (next: EditPanelMode) => {
    // 原始碼區要隱藏時，焦點先回到節點，不結束編輯（手機的節點在面板下方，不取得焦點）
    if (next === 'render' && !isMobile()) focusNodeEditor(ref.current)
    saveMode(next)
  }

  const setAlign = (align: TextAlign) => {
    if (relation) return false
    store.setStyle({ align })
  }
  useShortcutCommand('alignLeft', () => setAlign('left'))
  useShortcutCommand('alignCenter', () => setAlign('center'))
  useShortcutCommand('alignRight', () => setAlign('right'))
  // 手機的編輯面板佔滿畫面，結束編輯後再設定樣式
  useShortcutCommand('toggleNodeStyle', () => {
    if (isMobile()) return false
    onToggleStyle()
  })

  const noteTypes = useNoteTypes()
  /** 編輯區有 > 行時才能選備註類型、切換備註展開 */
  const noteTarget = item && hasNoteLines(content) ? ({ kind: relation ? 'relation' : 'node', id: item.id } as const) : undefined
  const note: NoteControls | undefined = item &&
    noteTarget && {
      typeId: item.noteType,
      shown: item.noteDisplay === 'shown',
      onTypeChange: (typeId) => store.setNoteType(noteTarget, typeId),
      onShownChange: (shown) => store.setEditingNoteShown(noteTarget, shown),
    }
  useShortcutCommand('toggleEditingNoteShown', () => {
    if (!note) return false
    note.onShownChange(!note.shown)
  })
  /** 關聯線上的輸入框只有純文字，沒有原始碼區時不能插入 */
  const disabled = relation !== undefined && mode === 'render'
  const menu = usePanelMenu((kind) => {
    if (kind === 'convert') return place === 'selection' && !disabled
    if (kind === 'noteType') return place === 'note' && note !== undefined
    return kind === 'mode' || kind === 'position' || (place === 'formula' && !disabled)
  })
  const image = useImageTools(content, mode !== 'source')
  const name = (relation ? labelOf(content) : plainText(splitNoteLines(content).content)).replaceAll('\n', ' ').trim() || '（空白）'

  return (
    <SidePanel
      ref={ref}
      title="編輯"
      onClose={commitEditing}
      panel="edit"
      keepFocus
      fullScreenOnMobile
      header={<EditHeader name={name} tabs={tabs} mode={mode} onModeChange={setMode} placement={placement} history={getAvailableActions(state)} menu={menu} />}
    >
      <div className="flex h-full flex-col">
        <div className="flex min-h-0 flex-1 mobile:flex-col">
          {mode !== 'render' && (
            <div className="min-h-0 min-w-0 flex-1 overflow-y-auto">
              <SourceEditor store={store} session={session} initial={content} />
            </div>
          )}
          {mode !== 'source' && (
            <div
              ref={image.pane}
              aria-label="渲染結果"
              className={`box-border min-h-0 min-w-0 flex-1 overflow-y-auto px-4 py-3 text-left text-14 leading-6 whitespace-pre-wrap text-ink mobile:text-16 [overflow-wrap:anywhere] [&_.mind-image]:cursor-pointer [&_.mind-image[data-picked]]:rounded-sm [&_.mind-image[data-picked]]:outline-3 [&_.mind-image[data-picked]]:outline-accent ${
                mode === 'both' ? 'border-l border-l-line mobile:border-t mobile:border-l-0 mobile:border-t-line' : ''
              }`}
              onClick={image.onClick}
            >
              {content.length > 0 ? (
                <FormulaRendererProvider
                  value={(latex, display) => formulaView(latex, display, latex === formula?.latex ? renderDraftFormula : undefined)}
                >
                  <ContentWithNotes
                    content={formula ? withEditingFormula(content, formula, formula.source) : content}
                    noteStyle={resolveNoteStyle(item ?? {}, noteTypes)}
                    loadImage={session.loadImage}
                  />
                </FormulaRendererProvider>
              ) : (
                <span className="text-faint">（空白）</span>
              )}
            </div>
          )}
        </div>
        {image.picked && (
          <ImageTools
            key={image.at}
            image={image.picked}
            onResize={(width) => changeDraft(resizeImage(content, image.at!, width))}
            onPreview={() => image.setPreview(image.picked!.assetId)}
            onDelete={() => {
              image.close()
              changeDraft(removeSegment(content, image.at!))
            }}
            onClose={image.close}
          />
        )}
        <div data-panel-foot className="flex flex-none flex-col">
          <EditActionBar
            place={place}
            note={note}
            menu={menu}
            saveImage={relation ? undefined : session.saveImage}
            formula={formula}
            sourceOnly={mode === 'source'}
            disabled={disabled}
          />
        </div>
      </div>
      {image.preview && <ImagePreview assetId={image.preview} loadImage={session.loadImage} onClose={() => image.setPreview(null)} />}
    </SidePanel>
  )
}

/** 渲染結果中點到的圖片：以外框標示，按 Esc 先取消點選 */
function useImageTools(content: Segment[], visible: boolean) {
  const pane = useRef<HTMLDivElement>(null)
  const [at, setAt] = useState<number | null>(null)
  const [preview, setPreview] = useState<string | null>(null)
  const segment = at === null || !visible ? undefined : content[at]
  const picked = segment?.type === 'image' ? segment : undefined
  const open = picked !== undefined
  useEffect(() => {
    const order = imageOrder(content)
    pane.current?.querySelectorAll('.mind-image').forEach((element, n) => element.toggleAttribute('data-picked', open && order[n] === at))
  })
  useEffect(() => (open ? registerEscapeLayer(() => setAt(null)) : undefined), [open])
  return {
    pane,
    at,
    picked,
    preview,
    setPreview,
    onClick: (e: MouseEvent<HTMLElement>) => setAt(clickedImage(e.currentTarget, e.target, content, imageOrder(content))),
    close: () => setAt(null),
  }
}

interface SourceProps {
  store: EditorStore
  session: FileSession
  initial: Segment[]
}

/** 原始語法編輯區：輸入即同步到節點；失去焦點不結束編輯 */
function SourceEditor({ store, session, initial }: SourceProps) {
  const shortcuts = useShortcutStore()
  const animation = useAnimationStore()
  const ref = useRef<HTMLDivElement>(null)
  const start = useRef(initial)
  const [link, setLink] = useState<LinkTarget | null>(null)
  const [self] = useState(() => ({}))
  const [actions] = useState(() =>
    createActions(
      () => commitEditing(),
      false,
      store,
      session.loadImage,
      session.saveImage,
      (next, edit) => publishDraft(textToFormula(next), self, edit),
      setLink,
      moveEditing,
    ),
  )

  /** 編輯面板底部那一列點公式符號時插入 */
  const insertLatex = useRef<(command: LatexCommand) => void>(() => undefined)
  const [editor] = useState(() => ({ ...actions, insertLatex: (command: LatexCommand) => insertLatex.current(command) }))

  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    el.innerHTML = contentToHtml(formulaToText(start.current), { filler: true })
    hydrateImages(el, session.loadImage)
    padImages(el)
    const detach = actions.attach(el)
    highlightFormulas(el)
    document.addEventListener('selectionchange', actions.saveSelection)
    let release: (() => void) | undefined
    const onFocus = () => {
      release?.()
      release = focusEditor(editor)
    }
    el.addEventListener('focus', onFocus)
    const stopNoteMarker = listenNoteMarker(el, actions)
    // 桌面才在節點與面板之間交換焦點（手機只在面板輸入）
    const unregisterFocus = isMobile() ? undefined : registerFocusTarget('panel', editor)
    // 手機在面板輸入：開啟時游標放在內容最後（先放好選取範圍，取得焦點時才不會跑到開頭）
    if (isMobile()) {
      const end = document.createRange()
      end.selectNodeContents(el)
      end.collapse(false)
      window.getSelection()?.removeAllRanges()
      window.getSelection()?.addRange(end)
      actions.focus()
    }
    return () => {
      detach()
      document.removeEventListener('selectionchange', actions.saveSelection)
      el.removeEventListener('focus', onFocus)
      stopNoteMarker()
      unregisterFocus?.()
      release?.()
      clearFormulaHighlight(el)
    }
  }, [actions, editor, session])

  /** 在節點輸入時，這裡跟著更新 */
  useEffect(
    () =>
      subscribeDraft((content, source) => {
        if (source !== self && !contentEquals(normalizeContent(content), normalizeContent(actions.content()))) actions.reset(content)
      }),
    [actions, self],
  )

  useEffect(() => subscribeRestore(actions.restore), [actions])

  useKeepCaretVisible(ref, actions)

  const latex = useLatexAssist(() => ref.current && contentTarget(ref.current, actions), latexRegion)
  useEffect(() => {
    insertLatex.current = latex.insert
  })

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (latex.onKeyDown(e) || e.nativeEvent.isComposing || link) return
    if (!e.shiftKey) skipPadding(e.key)
    if (e.key === 'Escape') {
      // 只結束編輯，不讓其他面板也收到 Esc
      e.preventDefault()
      e.stopPropagation()
      escapeEditing(actions.commit)
      return
    }
    const action = matchAction(shortcuts.getState(), 'editing', comboFromEvent(e.nativeEvent))
    if (action || e.key === 'Enter' || e.key === 'Tab') e.preventDefault()
    const marker = formatMarker(action)
    if (marker) {
      actions.wrap(marker)
      return
    }
    switch (action) {
      case undefined:
        break
      case 'finishEditing':
        actions.commit()
        break
      case 'newLine':
        actions.newLine(animation.getState().autoNumber.editPanel)
        break
      case 'indent':
      case 'outdent':
        actions.indent(action)
        break
      case 'insertLink':
        actions.openLink()
        break
      case 'convertNoteBelow':
      case 'convertNoteParagraph':
      case 'convertNoteLine':
        actions.convertNote(NOTE_CONVERT_ACTIONS[action]!)
        break
      case 'convertTable':
        actions.convertTable()
        break
      case 'codeBlock':
        actions.insertCodeBlock()
        break
      case 'insertNote':
        actions.insertNote()
        break
      case 'toggleEditFocus':
        toggleEditFocus('panel')
        break
      default:
        if (!runShortcutCommand(action)) runEditingAction(action)
    }
  }

  return (
    <>
      <div
        ref={ref}
        role="textbox"
        aria-multiline="true"
        aria-label="節點內容（原始碼）"
        className="box-border min-h-full w-full cursor-text px-4 py-3 text-left text-14 leading-6 mobile:text-16 whitespace-pre-wrap text-ink outline-none select-text [overflow-wrap:anywhere]"
        contentEditable
        suppressContentEditableWarning
        spellCheck={false}
        onInput={(e) => {
          actions.update()
          latex.onInput(e.nativeEvent as InputEvent)
        }}
        onSelect={latex.onSelect}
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
        onBlur={latex.close}
      />
      {latex.list}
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
