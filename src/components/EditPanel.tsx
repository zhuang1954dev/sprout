import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { KeyboardEvent, ReactNode } from 'react'
import { contentEquals, normalizeContent, plainText, removeSegment, resizeImage } from '../core/content'
import { formatLink } from '../core/linkSyntax'
import type { Segment, TextAlign } from '../core/model'
import { latexRegion } from '../core/latexContext'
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
  inputEditor,
  isInEditPanel,
  publishDraft,
  registerFocusTarget,
  runEditingAction,
  moveEditing,
  subscribeDraft,
  subscribeRestore,
  toggleEditFocus,
} from './editorBridge'
import { clearFormulaHighlight, highlightFormulas } from './formulaHighlight'
import { EditToolbar } from './EditToolbar'
import { formatMarker } from './inlineFormats'
import { ImagePreview } from './ImagePreview'
import { ImageTools } from './ImageTools'
import { clickedImage } from './clickedImage'
import { contentTarget } from './latexTarget'
import { LinkDialog } from './LinkDialog'
import { isMobile } from './mobile'
import { DockMenu } from './DockMenu'
import type { EditPanelPosition } from '../storage/editPanelDock'
import type { TitleDragHandlers } from './useTitleDrag'
import { ModeSwitch } from './ModeSwitch'
import { usePanelMode } from './usePanelMode'
import { ContentWithNotes } from './ContentWithNotes'
import { NoteShownSwitch } from './NoteShownSwitch'
import { NoteTypeSelect } from './NoteTypeSelect'
import { useNoteTypes } from './noteTypeContext'
import { resolveNoteStyle } from '../core/note'
import { hasNoteLines, imageOrder, labelOf, splitNoteLines } from '../core/noteLines'
import { relationsOf } from '../core/relations'
import { useShortcutStore } from './shortcutKeys'
import { runShortcutCommand, useShortcutCommand } from './shortcutCommands'
import { useAnimationStore } from './animationContext'
import { useLatexAssist } from './useLatexAssist'
import { SidePanel } from './SidePanel'
import { NodeStyleRows } from './style/NodeStyleRows'
import { StyleGroupList } from './style/StyleGroupList'
import type { StyleItem } from './style/styleItems'
import { TEXT_STYLE_ITEMS } from './style/styleItems'

interface Props {
  store: EditorStore
  session: FileSession
  /** 編輯中的節點內容（開啟時沒有編輯中的內容才使用） */
  content: Segment[]
  /** 手機標題列的「編輯／備註」切換 */
  tabs?: ReactNode
  /** 編輯關聯線標籤時為該線的 ID；沒有時編輯節點 */
  relationId?: string
  /** 桌面的位置 */
  dock: EditPanelPosition
  onDockChange: (dock: EditPanelPosition) => void
  titleDrag: TitleDragHandlers
  /** 電腦的樣式面板；手機在編輯面板中展開 */
  stylePanel: { open: boolean; onToggle: () => void }
}

/** 手機在編輯面板中展開的項目（對齊在工具列） */
const inSheet = (item: StyleItem) => item !== 'align'

/** 編輯面板：編輯節點或關聯線標籤時開啟（桌面固定在右、左、下或浮動，手機全螢幕），和節點（線上的輸入框）即時同步；結束編輯時關閉 */
export function EditPanel({ store, session, content: initial, tabs, relationId, dock, onDockChange, titleDrag, stylePanel }: Props) {
  const ref = useRef<HTMLElement>(null)
  const [mode, saveMode] = usePanelMode()
  const [content, setContent] = useState(() => currentDraft() ?? initial)
  const [styleOpen, setStyleOpen] = useState(false)
  const [imageAt, setImageAt] = useState<number | null>(null)
  const [preview, setPreview] = useState<string | null>(null)
  const state = useEditorState(store)
  const node = relationId === undefined && state.editingId ? currentCanvas(state).nodes[state.editingId] : undefined
  const relation = relationId === undefined ? undefined : relationsOf(currentCanvas(state))[relationId]
  const item = relation ?? node
  const available = getAvailableActions(state)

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
  const styleToggle = isMobile() ? { open: styleOpen, onToggle: () => setStyleOpen((open) => !open) } : stylePanel
  useShortcutCommand('toggleNodeStyle', () => {
    if (relation && isMobile()) return false
    styleToggle.onToggle()
  })
  useShortcutCommand('showSource', () => setMode('source'))
  useShortcutCommand('showRender', () => setMode('render'))
  useShortcutCommand('showBoth', () => setMode('both'))

  const noteTypes = useNoteTypes()
  const split = splitNoteLines(content)
  /** 編輯區有 > 行時才能選備註類型、切換備註展開 */
  const noteTarget = item && hasNoteLines(content) ? ({ kind: relation ? 'relation' : 'node', id: item.id } as const) : undefined
  const noteShown = item?.noteDisplay === 'shown'
  useShortcutCommand('toggleEditingNoteShown', () => {
    if (!noteTarget) return false
    store.setEditingNoteShown(noteTarget, !noteShown)
  })
  const typeSelect = item && noteTarget && (
    <>
      <NoteTypeSelect store={store} target={noteTarget} typeId={item.noteType} />
      <NoteShownSwitch store={store} target={noteTarget} shown={noteShown} />
    </>
  )
  const modes = (
    <>
      {typeSelect && <span className="hidden mobile:contents">{typeSelect}</span>}
      <DockMenu value={dock} onChange={onDockChange} />
      <ModeSwitch mode={mode} onChange={setMode} />
    </>
  )
  const styleRows = (items: readonly StyleItem[]) =>
    node && <NodeStyleRows id={node.id} style={node.style} items={items} onPreview={store.previewStyle} onChange={store.setStyle} />
  const picked = imageAt === null ? undefined : content[imageAt]

  return (
    <SidePanel ref={ref} title="編輯" onClose={commitEditing} headerExtra={modes} panel="edit" keepFocus fullScreenOnMobile mobileTitle={tabs} titleDrag={titleDrag}>
      <div className="relative flex h-full flex-col">
        <div className="flex flex-none items-center gap-2 px-4 pt-2 pb-1">
          <p className="m-0 min-w-0 flex-1 truncate text-12 text-subtle">
            {relation ? '關聯線' : '節點'}：{(relation ? labelOf(content) : plainText(split.content)) || '（空白）'}
          </p>
          {typeSelect && <span className="contents mobile:hidden">{typeSelect}</span>}
        </div>
        <EditToolbar
          target={inputEditor}
          history={{ undo: available.undo, redo: available.redo, move: moveEditing }}
          saveImage={session.saveImage}
          style={relation ? undefined : styleToggle}
          align={relation ? undefined : { value: node?.style?.align, onChange: (align) => store.setStyle({ align }) }}
          formulaRequests={!relation}
          onDeleteNode={relation ? undefined : () => runEditingAction('editDeleteNode')}
        />
        {/* 桌面：文字色、字體大小常駐在編輯區上方；編輯關聯線時沒有 */}
        {!relation && (
          <div aria-label="文字樣式" className="flex-none border-b border-b-divider mobile:hidden">
            {styleRows(TEXT_STYLE_ITEMS)}
          </div>
        )}
        <div className="relative flex min-h-0 flex-1 mobile:flex-col">
          {mode !== 'render' && (
            <div className="min-h-0 min-w-0 flex-1 overflow-y-auto">
              <SourceEditor store={store} session={session} initial={content} />
            </div>
          )}
          {mode !== 'source' && (
            <div
              aria-label="渲染結果"
              className={`box-border min-h-0 min-w-0 flex-1 overflow-y-auto bg-surface px-4 py-3 text-left text-14 leading-6 whitespace-pre-wrap text-ink mobile:text-16 [overflow-wrap:anywhere] [&_.mind-image]:cursor-pointer ${
                mode === 'both' ? 'border-l border-l-divider mobile:border-t mobile:border-l-0 mobile:border-t-divider' : ''
              }`}
              onClick={(e) => setImageAt(clickedImage(e.currentTarget, e.target, content, imageOrder(content)))}
            >
              {content.length > 0 ? (
                <ContentWithNotes content={content} noteStyle={resolveNoteStyle(item ?? {}, noteTypes)} loadImage={session.loadImage} />
              ) : (
                <span className="text-faint">（空白）</span>
              )}
            </div>
          )}
          {imageAt !== null && picked?.type === 'image' && mode !== 'source' && (
            <ImageTools
              key={imageAt}
              image={picked}
              onResize={(width) => changeDraft(resizeImage(content, imageAt, width))}
              onPreview={() => setPreview(picked.assetId)}
              onDelete={() => {
                setImageAt(null)
                changeDraft(removeSegment(content, imageAt))
              }}
              onClose={() => setImageAt(null)}
            />
          )}
        </div>
        {preview && <ImagePreview assetId={preview} loadImage={session.loadImage} onClose={() => setPreview(null)} />}
        {styleOpen && !relation && (
          <div
            aria-label="節點樣式"
            className="absolute inset-x-0 bottom-0 z-20 hidden max-h-[60%] overflow-y-auto rounded-t-xl bg-white shadow-panel-up mobile:block"
          >
            <div className="sticky top-0 z-1 flex h-11 items-center justify-between border-b border-b-divider bg-white pr-2 pl-4">
              <span className="text-15 font-semibold">節點樣式</span>
              <button
                type="button"
                className="h-9 cursor-pointer rounded-lg border-none bg-transparent px-2 font-family-inherit text-15 font-semibold text-accent-strong"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => setStyleOpen(false)}
              >
                完成
              </button>
            </div>
            <StyleGroupList>{(items) => styleRows(items.filter(inSheet))}</StyleGroupList>
          </div>
        )}
      </div>
    </SidePanel>
  )
}

interface SourceProps {
  store: EditorStore
  session: FileSession
  initial: Segment[]
}

/** 原始語法編輯區：輸入即同步到節點；焦點移到節點不算結束編輯，移到其他地方則結束 */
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
      release = focusEditor(actions)
    }
    el.addEventListener('focus', onFocus)
    const stopNoteMarker = listenNoteMarker(el, actions)
    // 桌面才在節點與面板之間交換焦點（手機只在面板輸入）
    const unregisterFocus = isMobile() ? undefined : registerFocusTarget('panel', actions)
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
  }, [actions, session])

  /** 在節點輸入時，這裡跟著更新 */
  useEffect(
    () =>
      subscribeDraft((content, source) => {
        if (source !== self && !contentEquals(normalizeContent(content), normalizeContent(actions.content()))) actions.reset(content)
      }),
    [actions, self],
  )

  useEffect(() => subscribeRestore(actions.restore), [actions])

  const latex = useLatexAssist(() => ref.current && contentTarget(ref.current, actions), latexRegion)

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
        onBlur={(e) => {
          latex.close()
          // 焦點移到節點或面板內不算結束編輯；連結視窗開著、切換到其他視窗（例如選擇圖片檔案）時也不算
          // 手機的面板是全螢幕，只有按「完成」結束編輯
          if (link || isInEditPanel(e.relatedTarget) || !document.hasFocus() || isMobile()) return
          if (e.relatedTarget instanceof Element && e.relatedTarget.closest('.mind-editor')) return
          actions.commit()
        }}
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
