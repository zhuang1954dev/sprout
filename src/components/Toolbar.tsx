import type { Layout } from '../core/model'
import type { ShortcutSettings } from '../core/shortcuts'
import type { EditorStore } from '../store/editorStore'
import { getAvailableActions, getNoteDisplayActions } from '../store/availableActions'
import { currentCanvas, currentFile } from '../store/editorStore'
import { useEditorState } from '../store/useEditor'
import { indentEditing, moveEditing, openLinkEditing, saveEditing } from './editorBridge'
import { Icon, type IconName } from './Icon'
import { useShortcutCommand } from './shortcutCommands'
import { useShortcutKeys, withKey } from './shortcutKeys'

const LAYOUT_NAMES: Record<Layout, string> = { mindmap: '心智圖', logic: '邏輯圖' }
const LAYOUTS: Layout[] = ['mindmap', 'logic']

interface ActionSpec {
  icon: IconName
  label: string
  title: string
  enabled: boolean
  run: () => void
}

/** 桌面頂端列的圖示按鈕 */
const iconButton =
  'flex size-9 cursor-pointer items-center justify-center rounded-lg border-none bg-transparent p-0 text-icon hover:enabled:not-aria-pressed:bg-hover disabled:cursor-default disabled:text-faint aria-pressed:bg-accent-soft aria-pressed:text-accent-strong'

/** 手機操作列的圖示＋文字按鈕 */
const barButton =
  'flex h-14 min-w-0 flex-1 cursor-pointer flex-col items-center justify-center gap-0.75 rounded-xl border-none bg-transparent p-0 font-family-inherit text-11 text-icon disabled:cursor-default disabled:text-faint aria-pressed:bg-accent-soft aria-pressed:text-accent-strong'

/** 手機頂端列的圖示按鈕 */
const headerButton =
  'flex size-11 flex-none cursor-pointer items-center justify-center rounded-xl border-none bg-transparent p-0 text-icon disabled:cursor-default disabled:text-faint'

/** 編輯中按下時保存內容，仍在編輯中 */
function press(action: ActionSpec) {
  saveEditing()
  action.run()
}

function ActionButton({ action, className, withLabel, size }: { action: ActionSpec; className: string; withLabel?: boolean; size?: number }) {
  return (
    <button
      type="button"
      title={action.title}
      aria-label={withLabel ? undefined : action.label}
      className={className}
      disabled={!action.enabled}
      onMouseDown={(e) => e.preventDefault()}
      onClick={() => press(action)}
    >
      <Icon name={action.icon} size={size} />
      {withLabel && action.label}
    </button>
  )
}

/** 上一步、下一步；編輯中逐步退回輸入的內容，仍在編輯中 */
function historyActions(
  store: EditorStore,
  available: ReturnType<typeof getAvailableActions>,
  editing: boolean,
  keys: ShortcutSettings,
): ActionSpec[] {
  return [
    { icon: 'undo', label: '上一步', title: withKey('上一步', keys, editing ? 'editUndo' : 'undo'), enabled: available.undo, run: editing ? () => moveEditing('undo') : store.undo },
    { icon: 'redo', label: '下一步', title: withKey('下一步', keys, editing ? 'editRedo' : 'redo'), enabled: available.redo, run: editing ? () => moveEditing('redo') : store.redo },
  ]
}

/** 手機頂端列右側的上一步、下一步 */
export function MobileHistory({ store }: { store: EditorStore }) {
  const state = useEditorState(store)
  const keys = useShortcutKeys()
  return (
    <>
      {historyActions(store, getAvailableActions(state), state.session !== null, keys).map((action) => (
        <ActionButton key={action.label} action={action} className={headerButton} size={22} />
      ))}
    </>
  )
}

export function Toolbar({ store, markdownOpen, onToggleMarkdown }: { store: EditorStore; markdownOpen: boolean; onToggleMarkdown: () => void }) {
  const state = useEditorState(store)
  const available = getAvailableActions(state)
  const noteDisplay = getNoteDisplayActions(state)
  const keys = useShortcutKeys()
  const canvas = currentCanvas(state)
  const otherLayout: Layout = canvas.layout === 'mindmap' ? 'logic' : 'mindmap'
  const editing = state.editingId !== null

  useShortcutCommand('toggleLayout', () => store.setLayout(otherLayout))

  const editingActions: ActionSpec[] = [
    { icon: 'indent', label: '增加縮排', title: withKey('增加行首縮排', keys, 'indent'), enabled: true, run: () => indentEditing('indent') },
    { icon: 'outdent', label: '減少縮排', title: withKey('減少行首縮排', keys, 'outdent'), enabled: true, run: () => indentEditing('outdent') },
    { icon: 'link', label: '連結', title: withKey('插入或修改連結', keys, 'insertLink'), enabled: true, run: openLinkEditing },
  ]
  const collapseActions: ActionSpec[] = [
    { icon: 'expandAll', label: '全部展開', title: withKey('全部展開', keys, 'toggleAllCollapsed'), enabled: available.expandAll, run: () => store.setAllCollapsed(false) },
    { icon: 'collapseAll', label: '全部收合', title: withKey('全部收合', keys, 'toggleAllCollapsed'), enabled: available.collapseAll, run: () => store.setAllCollapsed(true) },
  ]
  const noteActions: ActionSpec[] = [
    { icon: 'noteShowAll', label: '展開備註', title: withKey('全部展開備註', keys, 'showAllNotes'), enabled: noteDisplay.showAll, run: () => store.setAllNoteShown(true) },
    { icon: 'noteHideAll', label: '收起備註', title: withKey('全部收起備註', keys, 'hideAllNotes'), enabled: noteDisplay.hideAll, run: () => store.setAllNoteShown(false) },
  ]

  const desktopGroups: { name: string; actions: ActionSpec[] }[] = [
    { name: '收合', actions: collapseActions },
    { name: '備註顯示', actions: noteActions },
    { name: '歷史', actions: historyActions(store, available, state.session !== null, keys) },
    ...(editing ? [{ name: '編輯', actions: editingActions }] : []),
  ]
  const mobileActions: ActionSpec[] = [
    ...collapseActions,
    ...noteActions,
    { icon: 'layout', label: LAYOUT_NAMES[canvas.layout], title: `切換為${LAYOUT_NAMES[otherLayout]}`, enabled: true, run: () => store.setLayout(otherLayout) },
  ]

  const chooseLayout = (layout: Layout) => {
    saveEditing()
    if (layout !== canvas.layout) store.setLayout(layout)
  }

  return (
    <div
      className="relative z-10 flex-none border-b border-b-line-soft bg-surface mobile:border-t mobile:border-b-0 mobile:border-t-line-soft mobile:bg-white"
      role="toolbar"
    >
      <div className="flex h-13 items-center gap-1.5 pr-3 pl-4 mobile:hidden">
        <div className="mr-3 min-w-0 truncate text-14 text-subtle">
          {currentFile(state).title} <span className="text-faint">/</span> <span className="text-ink">{canvas.title}</span>
        </div>
        {desktopGroups.map((group) => (
          <div key={group.name} role="group" aria-label={group.name} className="flex flex-none gap-0.5 border-l border-l-line-soft px-1.5">
            {group.actions.map((action) => (
              <ActionButton key={action.label} action={action} className={iconButton} />
            ))}
          </div>
        ))}
        <div className="ml-auto flex flex-none items-center gap-2.5">
          <div role="group" aria-label="版面" className="flex rounded-lg bg-segment p-0.75">
            {LAYOUTS.map((layout) => (
              <button
                key={layout}
                type="button"
                title={layout === otherLayout ? withKey(`切換為${LAYOUT_NAMES[layout]}`, keys, 'toggleLayout') : `切換為${LAYOUT_NAMES[layout]}`}
                aria-pressed={canvas.layout === layout}
                className="h-7.5 cursor-pointer rounded-md border-none bg-transparent px-3 font-family-inherit text-13 text-muted aria-pressed:bg-white aria-pressed:text-ink aria-pressed:shadow-segment"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => chooseLayout(layout)}
              >
                {LAYOUT_NAMES[layout]}
              </button>
            ))}
          </div>
          <button
            type="button"
            aria-pressed={markdownOpen}
            title={withKey(markdownOpen ? '關閉 Markdown' : '開啟 Markdown', keys, 'toggleMarkdown')}
            className="flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border-none bg-transparent px-2.75 font-family-inherit text-14 text-ink hover:not-aria-pressed:bg-hover aria-pressed:bg-accent-soft aria-pressed:text-accent-strong"
            onMouseDown={(e) => e.preventDefault()}
            onClick={onToggleMarkdown}
          >
            <Icon name="markdown" size={18} />
            Markdown
          </button>
        </div>
      </div>
      <div className="hidden mobile:block">
        <div className="flex gap-0.5 px-1.5 pt-1.5 pb-[calc(--spacing(1.5)+env(safe-area-inset-bottom))]">
          {mobileActions.map((action) => (
            <ActionButton key={action.label} action={action} className={barButton} withLabel size={22} />
          ))}
        </div>
      </div>
    </div>
  )
}
