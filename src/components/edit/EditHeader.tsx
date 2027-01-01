import { useRef } from 'react'
import type { ReactNode } from 'react'
import type { BesideSide, EditWay, PanelMode } from '../../core/editWay'
import { BESIDE_MAXIMIZE_MESSAGE, isBeside, modeLock } from '../../core/editWay'
import { EditWayCards } from '../editWay/EditWayCards'
import { Icon } from '../Icon'
import { isMobile } from '../mobile'
import { useShortcutCommand } from '../shortcutCommands'
import { useShortcutKeys, withKey } from '../shortcutKeys'
import { showToast } from '../toast'
import type { TitleDragHandlers } from '../useTitleDrag'
import { DropMenu } from './DropMenu'
import { PanelButton } from './PanelButton'
import type { PanelMenu } from './panelMenu'

/** 編輯方式與放大；手機固定全螢幕，只使用編輯方式的 mode */
export interface PanelPlacement {
  way: EditWay
  /** 是否可以放在節點旁邊；整張 Markdown 沒有單一節點，不提供 */
  canBeside: boolean
  onWayChange: (patch: Partial<EditWay>) => void
  maximized: boolean
  onToggleMaximized: () => void
  /** 拖曳標題列；放大時不能拖曳 */
  titleDrag?: TitleDragHandlers
}

interface Props {
  /** 編輯中的節點或線的名稱 */
  name: string
  /** 手機以此取代名稱（「編輯／備註」切換） */
  tabs?: ReactNode
  placement: PanelPlacement
  history: { undo: boolean; redo: boolean }
  /** 手機標題列的上一步、下一步 */
  onMove: (direction: 'undo' | 'redo') => void
  /** 整張 Markdown 才有「複製」（手機在功能列） */
  onCopy?: () => void
  menu: PanelMenu
  /** 功能列目前是否顯示，與切換的動作 */
  functionBar: { shown: boolean; toggle: () => void }
  onClose: () => void
}

/** 編輯面板的標題列；電腦為名稱、功能列、編輯方式、放大、關閉，手機為名稱、上一步、下一步、編輯方式、功能列、完成 */
export function EditHeader({ name, tabs, placement, history, onMove, onCopy, menu, functionBar, onClose }: Props) {
  const keys = useShortcutKeys()
  const bar = useRef<HTMLDivElement>(null)
  const { way, canBeside, onWayChange, maximized, titleDrag } = placement
  const beside = isBeside(way.position)
  const onToggleMaximized = beside ? () => showToast(BESIDE_MAXIMIZE_MESSAGE) : placement.onToggleMaximized
  const onDesktop = (run: () => void) => () => {
    if (isMobile()) return false
    run()
  }
  const showMode = (mode: PanelMode) => () => {
    const lock = modeLock(way)
    if (lock) showToast(lock)
    else onWayChange({ mode })
  }
  useShortcutCommand('showSource', showMode('source'))
  useShortcutCommand('showRender', showMode('render'))
  useShortcutCommand('showSideBySide', showMode('sideBySide'))
  useShortcutCommand('showStacked', showMode('stacked'))
  const placeBeside = (position: BesideSide) => () => {
    if (isMobile() || !canBeside) return false
    onWayChange({ position })
  }
  useShortcutCommand('editBesideRight', placeBeside('nodeRight'))
  useShortcutCommand('editBesideBelow', placeBeside('nodeBelow'))
  useShortcutCommand('dockEditRight', onDesktop(() => onWayChange({ position: 'right' })))
  useShortcutCommand('dockEditLeft', onDesktop(() => onWayChange({ position: 'left' })))
  useShortcutCommand('dockEditBottom', onDesktop(() => onWayChange({ position: 'bottom' })))
  useShortcutCommand('floatEdit', onDesktop(() => onWayChange({ position: 'floating' })))
  useShortcutCommand('toggleMaximized', onDesktop(onToggleMaximized))
  useShortcutCommand('maximizePanel', onDesktop(onToggleMaximized))
  useShortcutCommand('openEditWayMenu', () => menu.toggle('way'))

  const toggleFunctionBar = () => {
    menu.close()
    functionBar.toggle()
  }
  useShortcutCommand('toggleFunctionBar', toggleFunctionBar)

  const functionBarButton = (
    <PanelButton
      icon="functionBar"
      label="功能列"
      title={withKey(functionBar.shown ? '隱藏功能列' : '顯示功能列', keys, 'toggleFunctionBar')}
      pressed={functionBar.shown}
      onClick={toggleFunctionBar}
    />
  )
  const sizeLabel = maximized ? '縮回' : '放大'
  return (
    <>
      <div
        ref={bar}
        {...titleDrag}
        className={`@container flex h-12.5 flex-none items-center border-b border-b-line pr-2 pl-4 mobile:h-14 mobile:pr-1.5 mobile:pl-3 ${
          titleDrag ? 'cursor-move touch-none select-none mobile:cursor-auto mobile:touch-auto' : ''
        }`}
      >
        <span title={name} className={`min-w-0 flex-1 truncate text-15 ${tabs ? 'mobile:hidden' : ''}`}>
          {name}
        </span>
        {tabs && <span className="hidden flex-1 mobile:block">{tabs}</span>}
        <span className="hidden flex-none mobile:flex">
          <PanelButton icon="undo" label="上一步" title={withKey('上一步', keys, 'editUndo')} disabled={!history.undo} onClick={() => onMove('undo')} />
          <PanelButton icon="redo" label="下一步" title={withKey('下一步', keys, 'editRedo')} disabled={!history.redo} onClick={() => onMove('redo')} />
        </span>
        <span className="flex flex-none mobile:hidden">{functionBarButton}</span>
        <PanelButton
          icon="editWay"
          label="編輯方式"
          title={withKey('編輯方式', keys, 'openEditWayMenu')}
          expanded={menu.kind === 'way'}
          onClick={() => menu.toggle('way')}
        />
        <span className="hidden flex-none mobile:flex">{functionBarButton}</span>
        <span className="flex flex-none items-center mobile:hidden">
          <PanelButton icon={maximized ? 'restore' : 'maximize'} label={sizeLabel} title={withKey(sizeLabel, keys, 'toggleMaximized')} iconWhenNarrow={onCopy !== undefined} unavailable={beside} onClick={onToggleMaximized} />
          {onCopy && <PanelButton icon="copy" label="複製" title="複製整張 Markdown" iconWhenNarrow onClick={onCopy} />}
          <button
            type="button"
            aria-label="關閉面板"
            title="關閉（Esc）"
            className="flex size-8 cursor-pointer items-center justify-center rounded-lg border-none bg-transparent p-0 text-icon hover:bg-hover"
            onMouseDown={(e) => e.preventDefault()}
            onClick={onClose}
          >
            <Icon name="close" size={16} />
          </button>
        </span>
        <button
          type="button"
          className="ml-1 hidden h-9 flex-none cursor-pointer rounded-lg border-none bg-accent px-2.75 font-family-inherit text-14 text-white mobile:block"
          onMouseDown={(e) => e.preventDefault()}
          onClick={onClose}
        >
          完成
        </button>
      </div>
      {menu.kind === 'way' && (
        <DropMenu
          label="編輯方式"
          anchor={() => bar.current?.querySelector('[aria-expanded="true"]')}
          within={() => bar.current}
          onClose={menu.close}
          className="w-93 max-w-[calc(100vw-24px)] p-2 mobile:w-87"
        >
          <EditWayCards
            way={way}
            beside={canBeside}
            onChange={(next) => {
              menu.close()
              onWayChange(next)
            }}
            editing
          />
        </DropMenu>
      )}
    </>
  )
}
