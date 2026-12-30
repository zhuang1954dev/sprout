import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { ClipboardEvent, KeyboardEvent, MouseEvent } from 'react'
import type { NodeBox, Rect } from '../core/layout'
import type { MindNode, Segment } from '../core/model'
import type { NoteTarget } from '../core/note'
import type { ShortcutAction } from '../core/shortcuts'
import { comboFromEvent, matchAction } from '../core/shortcuts'
import { latexRegion } from '../core/latexContext'
import type { LatexCommand } from '../core/latexCommands'
import { formulaToText, textToFormula } from '../core/plainTextFormula'
import { contentEquals, normalizeContent } from '../core/content'
import { mergeNoteLines } from '../core/noteLines'
import type { EditorStore } from '../store/editorStore'
import { currentCanvas, currentFile } from '../store/editorStore'
import type { ContentPos } from './contentDom'
import { contentToHtml } from './contentDom'
import type { LinkTarget, SaveImage } from './contentEditor'
import { createActions, hydrateImages, listenNoteMarker, padImages, placeCaret, skipPadding } from './contentEditor'
import { isMobile } from './mobile'
import { formatMarker } from './inlineFormats'
import { runShortcutCommand } from './shortcutCommands'
import { useAnimationStore } from './animationContext'
import { useLatexAssist } from './useLatexAssist'
import {
  NOTE_CONVERT_ACTIONS,
  focusEditor,
  focusPanelOnStart,
  escapeEditing,
  publishDraft,
  registerEditor,
  clearDraft,
  moveEditing,
  registerFocusTarget,
  subscribeDraft,
  subscribeRestore,
  toggleEditFocus,
} from './editorBridge'
import { clearFormulaHighlight, highlightFormulas } from './formulaHighlight'
import type { LoadImage } from './imageUrl'
import { contentTarget } from './latexTarget'
import { LinkDialog } from './LinkDialog'
import { useShortcutStore } from './shortcutKeys'
import { formatLink } from '../core/linkSyntax'
import { borderWidthOf, fontSizeOf, lineHeightOf, paddingOf } from './nodeAppearance'

interface Props {
  node: MindNode
  box: NodeBox
  store: EditorStore
  loadImage: LoadImage
  saveImage: SaveImage
  /** 進入編輯時點擊的內容位置；沒有時全選 */
  caretPos: ContentPos | null
  /** 進入編輯時取得焦點；從搜尋跳過來時留在搜尋框 */
  autoFocus: boolean
  /** 節點的標籤名稱：顯示在編輯器下方（節點本身），編輯器對齊內容區 */
  /** 編輯內容在節點框中的位置（扣掉標籤膠囊） */
  contentRect: Rect
  /** 這次編輯的識別 */
  editKey: string
  /** 編輯框的原始碼改變時通知畫布重新計算節點大小 */
  onDraft: (draft: { key: string; content: Segment[] }) => void
  /** 重新進入編輯並把游標放在內容最後 */
  startEditingAtEnd: (id: string) => void
}

const ENTER_GUARD_MS = 600

export function NodeEditor({ node, box, store, loadImage, saveImage, caretPos, autoFocus, startEditingAtEnd, contentRect, editKey, onDraft }: Props) {
  const shortcuts = useShortcutStore()
  const animation = useAnimationStore()
  const ref = useRef<HTMLDivElement>(null)
  const [merged] = useState(() => mergeNoteLines(node.content, node.note))
  const initial = useRef({ content: merged, caretPos, loadImage, focus: autoFocus && !isMobile() })
  const [link, setLink] = useState<LinkTarget | null>(null)
  /** 同步內容時用來辨認來源 */
  const [self] = useState(() => ({}))
  const [actions] = useState(() =>
    createActions(
      (content) => {
        clearDraft()
        store.updateContentWithNote(node.id, content)
      },
      true,
      store,
      loadImage,
      saveImage,
      (next, edit) => {
        onDraft({ key: editKey, content: next })
        publishDraft(textToFormula(next), self, edit)
      },
      setLink,
      moveEditing,
    ),
  )
  /** 編輯面板底部那一列點公式符號時插入 */
  const insertLatex = useRef<(command: LatexCommand) => void>(() => undefined)
  const [editor] = useState(() => ({ ...actions, insertLatex: (command: LatexCommand) => insertLatex.current(command) }))
  const nodeId = node.id
  const mountedAt = useRef(0)
  const runRef = useRef<(action: ShortcutAction) => void>(() => undefined)

  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    mountedAt.current = performance.now()
    const { content, caretPos: pos, loadImage: load, focus } = initial.current
    el.innerHTML = contentToHtml(formulaToText(content), { filler: true })
    hydrateImages(el, load)
    padImages(el)
    const detach = actions.attach(el)
    highlightFormulas(el)
    // 手機在全螢幕編輯面板輸入，節點上不取得焦點（不跳出鍵盤）
    if (focus) el.focus({ preventScroll: true })
    if (focus || isMobile()) {
      placeCaret(el, content, pos)
      actions.saveSelection()
    }
    document.addEventListener('selectionchange', actions.saveSelection)
    const stopNoteMarker = listenNoteMarker(el, actions)
    const target: NoteTarget = { kind: 'node', id: nodeId }
    const unregister = registerEditor({
      ...editor,
      run: (action) => runRef.current(action),
      save: store.saveEditing,
      record: (content, edit) => store.recordEdit(target, content, edit),
      move: store.moveEditing,
    })
    const unregisterFocus = registerFocusTarget('node', actions)
    publishDraft(content, self)
    // 桌面依設定把輸入焦點交給編輯面板，游標位置不變
    if (focus && animation.getState().editFocus === 'panel') focusPanelOnStart()
    return () => {
      detach()
      document.removeEventListener('selectionchange', actions.saveSelection)
      stopNoteMarker()
      unregisterFocus()
      unregister()
      clearFormulaHighlight(el)
    }
  }, [actions, editor, self, animation, store, nodeId])

  /** 退回或重做編輯中的一步 */
  useEffect(
    () =>
      subscribeRestore((state) => {
        actions.restore(state)
        onDraft({ key: editKey, content: state.content })
      }),
    [actions, editKey, onDraft],
  )

  /** 在編輯面板輸入時，節點跟著更新 */
  useEffect(
    () =>
      subscribeDraft((content, source) => {
        if (source !== self && !contentEquals(normalizeContent(content), normalizeContent(actions.content()))) actions.reset(content)
      }),
    [actions, self],
  )

  const latex = useLatexAssist(() => ref.current && contentTarget(ref.current, actions), latexRegion)
  useEffect(() => {
    insertLatex.current = latex.insert
  })

  /** 快捷鍵設定「編輯中」情境的動作；編輯面板中按下時也由這裡執行 */
  const run = (action: ShortcutAction | undefined) => {
    const marker = formatMarker(action)
    if (marker) {
      actions.wrap(marker)
      return
    }
    switch (action) {
      case 'finishEditing':
        actions.commit()
        break
      case 'newLine':
        actions.newLine(animation.getState().autoNumber.node)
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
      case 'editAddChild':
        actions.commit()
        store.addChild()
        break
      case 'editAddSibling':
        if (node.parentId === null) break
        actions.commit()
        store.addSibling()
        break
      case 'editMoveUp':
      case 'editMoveDown': {
        const offset = action === 'editMoveUp' ? -1 : 1
        if (node.parentId === null) break
        const siblings = currentCanvas(store.getState()).nodes[node.parentId].children
        const index = siblings.indexOf(node.id) + offset
        if (index < 0 || index >= siblings.length) break
        actions.commit()
        store.moveSelected(offset)
        startEditingAtEnd(node.id)
        break
      }
      case 'editDeleteNode':
        if (node.parentId === null) break
        actions.commit()
        store.deleteSelected(true)
        break
      case 'editUndo':
        moveEditing('undo')
        break
      case 'editRedo':
        moveEditing('redo')
        break
      case 'toggleEditFocus':
        if (!isMobile()) toggleEditFocus('node')
        break
      default:
        if (action) runShortcutCommand(action)
    }
  }
  useEffect(() => {
    runRef.current = run
  })

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (latex.onKeyDown(e) || e.nativeEvent.isComposing || link) return
    if (!e.shiftKey) skipPadding(e.key)
    if (e.key === 'Escape') {
      e.preventDefault()
      escapeEditing(actions.commit)
      return
    }
    const action = matchAction(shortcuts.getState(), 'editing', comboFromEvent(e.nativeEvent))
    // 沒有指定動作的 Enter、Tab 也不交給瀏覽器（避免插入區塊或移走焦點）
    if (action || e.key === 'Enter' || e.key === 'Tab') e.preventDefault()
    run(action)
  }

  const onPaste = (e: ClipboardEvent<HTMLDivElement>) => {
    e.preventDefault()
    actions.paste(e.clipboardData)
  }

  const onCopy = (e: ClipboardEvent<HTMLDivElement>, cut: boolean) => {
    e.preventDefault()
    actions.copy(e.clipboardData, cut)
  }

  /**
   * 手機點兩下進入編輯時，第二下的滑鼠相容事件落在剛出現的編輯器上；
   * 不讓瀏覽器依點擊座標移動游標或選字（公式展開後座標已對不上內容）
   */
  const onMouseDown = (e: MouseEvent<HTMLDivElement>) => {
    if (performance.now() - mountedAt.current < ENTER_GUARD_MS) e.preventDefault()
  }

  const padding = paddingOf(node)
  const chromeX = padding.x + borderWidthOf(node)
  const chromeY = padding.y + borderWidthOf(node)
  const fontSize = fontSizeOf(node)

  return (
    <>
    <div
      ref={ref}
      className={`mind-editor absolute m-0 box-border cursor-text overflow-hidden rounded-md border border-accent bg-white font-family-inherit text-ink outline-none select-text ${node.width === undefined ? 'whitespace-pre' : 'whitespace-pre-wrap [overflow-wrap:anywhere]'}`}
      contentEditable
      suppressContentEditableWarning
      spellCheck={false}
      style={{
        left: box.x + contentRect.x - chromeX,
        top: box.y + contentRect.y - chromeY,
        width: contentRect.width + chromeX * 2,
        height: contentRect.height + chromeY * 2,
        padding: `${padding.y}px ${padding.x}px`,
        fontSize,
        lineHeight: `${lineHeightOf(fontSize)}px`,
        textAlign: node.style.align ?? 'center',
      }}
      onInput={(e) => {
        actions.update()
        latex.onInput(e.nativeEvent as InputEvent)
      }}
      onSelect={latex.onSelect}
      onKeyDown={onKeyDown}
      onPaste={onPaste}
      onCopy={(e) => onCopy(e, false)}
      onCut={(e) => onCopy(e, true)}
      onMouseDown={onMouseDown}
      onDrop={(e) => e.preventDefault()}
      onFocus={() => focusEditor(editor)}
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
