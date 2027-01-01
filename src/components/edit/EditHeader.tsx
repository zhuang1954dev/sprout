import type { ReactNode } from 'react'
import type { ShortcutAction } from '../../core/shortcuts'
import type { EditPanelPosition } from '../../storage/editPanelDock'
import type { EditPanelMode } from '../../storage/editPanelMode'
import type { IconName } from '../Icon'
import { Icon } from '../Icon'
import { isMobile } from '../mobile'
import { useShortcutCommand } from '../shortcutCommands'
import { useShortcutKeys, withKey } from '../shortcutKeys'
import type { TitleDragHandlers } from '../useTitleDrag'
import { OptionStrip } from './OptionStrip'
import { PanelButton } from './PanelButton'
import type { PanelMenu } from './panelMenu'

/** 桌面的位置與放大；手機固定全螢幕 */
export interface PanelPlacement {
  position: EditPanelPosition
  onPositionChange: (position: EditPanelPosition) => void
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
  mode: EditPanelMode
  onModeChange: (mode: EditPanelMode) => void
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

const MODES: { mode: EditPanelMode; label: string; icon: IconName; action: ShortcutAction }[] = [
  { mode: 'source', label: '原始碼', icon: 'code', action: 'showSource' },
  { mode: 'render', label: '渲染結果', icon: 'preview', action: 'showRender' },
  { mode: 'both', label: '兩者', icon: 'split', action: 'showBoth' },
]

const POSITIONS: { position: EditPanelPosition; label: string; icon: IconName; action: ShortcutAction }[] = [
  { position: 'right', label: '右', icon: 'dockRight', action: 'dockEditRight' },
  { position: 'left', label: '左', icon: 'dockLeft', action: 'dockEditLeft' },
  { position: 'bottom', label: '下', icon: 'dockBottom', action: 'dockEditBottom' },
  { position: 'floating', label: '浮動', icon: 'dockFloat', action: 'floatEdit' },
]

/** 編輯面板的標題列；電腦為名稱、功能列、顯示模式、位置、放大、關閉，手機為名稱、上一步、下一步、顯示模式、功能列、完成 */
export function EditHeader({ name, tabs, mode, onModeChange, placement, history, onMove, onCopy, menu, functionBar, onClose }: Props) {
  const keys = useShortcutKeys()
  const { position, onPositionChange, maximized, onToggleMaximized, titleDrag } = placement
  const onDesktop = (run: () => void) => () => {
    if (isMobile()) return false
    run()
  }
  useShortcutCommand('showSource', () => onModeChange('source'))
  useShortcutCommand('showRender', () => onModeChange('render'))
  useShortcutCommand('showBoth', () => onModeChange('both'))
  useShortcutCommand('dockEditRight', onDesktop(() => onPositionChange('right')))
  useShortcutCommand('dockEditLeft', onDesktop(() => onPositionChange('left')))
  useShortcutCommand('dockEditBottom', onDesktop(() => onPositionChange('bottom')))
  useShortcutCommand('floatEdit', onDesktop(() => onPositionChange('floating')))
  useShortcutCommand('toggleMaximized', onDesktop(onToggleMaximized))
  useShortcutCommand('maximizePanel', onDesktop(onToggleMaximized))
  useShortcutCommand('openModeMenu', () => menu.toggle('mode'))
  useShortcutCommand('openPositionMenu', onDesktop(() => menu.toggle('position')))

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
      narrow="tight"
      onClick={toggleFunctionBar}
    />
  )
  const currentMode = MODES.find((item) => item.mode === mode)!
  const sizeLabel = maximized ? '縮回' : '放大'
  return (
    <>
      <div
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
          icon={currentMode.icon}
          label={currentMode.label}
          title={withKey('顯示模式', keys, 'openModeMenu')}
          expanded={menu.kind === 'mode'}
          narrow="tight"
          onClick={() => menu.toggle('mode')}
        />
        <span className="hidden flex-none mobile:flex">{functionBarButton}</span>
        <span className="flex flex-none items-center mobile:hidden">
          <PanelButton
            icon={POSITIONS.find((item) => item.position === position)!.icon}
            label="位置"
            title={withKey('面板位置', keys, 'openPositionMenu')}
            expanded={menu.kind === 'position'}
            narrow="tight"
            onClick={() => menu.toggle('position')}
          />
          <PanelButton icon={maximized ? 'restore' : 'maximize'} label={sizeLabel} title={withKey(sizeLabel, keys, 'toggleMaximized')} narrow={onCopy ? 'icon' : 'tight'} onClick={onToggleMaximized} />
          {onCopy && <PanelButton icon="copy" label="複製" title="複製整張 Markdown" narrow="icon" onClick={onCopy} />}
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
      {menu.kind === 'mode' && (
        <OptionStrip
          key="mode"
          label="顯示模式"
          onClose={menu.close}
          className="border-b border-b-line"
          groups={[
            MODES.map((item) => ({
              label: item.label,
              title: withKey(item.label, keys, item.action),
              selected: item.mode === mode,
              run: () => onModeChange(item.mode),
            })),
          ]}
        />
      )}
      {menu.kind === 'position' && (
        <OptionStrip
          key="position"
          label="面板位置"
          onClose={menu.close}
          className="border-b border-b-line"
          groups={[
            POSITIONS.map((item) => ({
              label: item.label,
              title: withKey(item.label, keys, item.action),
              selected: item.position === position && !maximized,
              run: () => onPositionChange(item.position),
            })),
          ]}
        />
      )}
    </>
  )
}
