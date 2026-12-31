import { useRef } from 'react'
import type { ReactNode, RefObject } from 'react'
import type { ActionGroup, NodeActionId } from '../../core/actionLayout'
import { groupColumns } from '../../core/actionLayout'
import { Icon } from '../Icon'
import { MARKED, MENU_ITEM } from '../page/menuKeys'
import { NO_SHORTCUTS, useOverlay } from '../page/overlays'
import { Popover } from '../page/Popover'
import { PopoverItem } from '../page/PopoverItem'
import type { ItemAction } from './useItemActions'

interface Props {
  groups: ActionGroup[]
  actions: Record<NodeActionId, ItemAction>
  /** 最下面的「編輯工具列」 */
  editToolbar: ItemAction
  onClose: () => void
}

/** 電腦的「⋯」：兩欄的動作清單，右邊顯示快捷鍵 */
export function DesktopMore({ groups, actions, editToolbar, onClose, anchor, bar }: Props & { anchor: RefObject<HTMLElement | null>; bar: RefObject<HTMLElement | null> }) {
  return (
    <Popover label="更多動作" anchor={anchor} bar={bar} placement="below" gap={8} className="w-120" list onClose={onClose}>
      <div data-panel="more" className="grid grid-cols-2 gap-x-1 [&_button]:scroll-mb-14">
        {groupColumns(groups).map((column, index) => (
          <div key={index}>
            {column.map((group) => (
              <section key={group.name} role="group" aria-label={group.name}>
                <h3 className="m-0 px-3 pt-2.5 pb-0.75 text-12 font-normal text-subtle">{group.name}</h3>
                {group.actions.map((id) => {
                  const action = actions[id]
                  return (
                    <PopoverItem
                      key={id}
                      icon={action.icon}
                      label={action.label}
                      note={action.keys}
                      active={action.pressed}
                      disabled={!action.enabled}
                      dense
                      onClick={() => {
                        onClose()
                        action.run()
                      }}
                    />
                  )
                })}
              </section>
            ))}
          </div>
        ))}
      </div>
      {/* 清單需要捲動時仍看得到 */}
      <div className="sticky bottom-0 -mx-2 mt-1 -mb-2 border-t border-t-line bg-white p-2">
        <EditToolbarItem action={editToolbar} onClose={onClose} />
      </div>
    </Popover>
  )
}

function EditToolbarItem({ action, onClose }: { action: ItemAction; onClose: () => void }) {
  return (
    <PopoverItem
      icon={action.icon}
      label={action.label}
      note={action.keys}
      dense
      onClick={() => {
        onClose()
        action.run()
      }}
    />
  )
}

/** 手機的面板，在底部的動作列上方 */
export const MOBILE_PANEL =
  'absolute inset-x-0 bottom-[calc(100%+--spacing(2.5))] z-11 box-border flex max-h-[calc(var(--app-height,100vh)-100px)] flex-col rounded-xl border border-line bg-white text-ink shadow-panel'
/** 手機的一個動作方塊 */
export const MOBILE_TILE =
  'box-border flex h-12.5 min-w-0 cursor-pointer flex-col items-center justify-center gap-0.5 rounded-lg p-0 font-family-inherit text-11 whitespace-nowrap'

/** 手機的動作依分組排成方塊 */
export function MobileGroups({ groups, renderTile }: { groups: readonly ActionGroup[]; renderTile: (id: NodeActionId) => ReactNode }) {
  return (
    <div className="grid min-h-0 touch-pan-y gap-1.5 overflow-y-auto p-2.5">
      {groups.map((group) => (
        <section key={group.name} role="group" aria-label={group.name} className="flex items-center gap-1">
          <h3 className="m-0 w-15.5 flex-none text-12 font-normal text-subtle">{group.name}</h3>
          <div className="grid min-w-0 flex-1 grid-cols-4 gap-1.25">{group.actions.map(renderTile)}</div>
        </section>
      ))}
    </div>
  )
}

/** 手機的「更多」：上移、下移可以連續按 */
const KEEP_OPEN: readonly NodeActionId[] = ['moveUp', 'moveDown']

export function MobileMore({ groups, actions, editToolbar, onClose }: Props) {
  const panel = useRef<HTMLDivElement>(null)
  useOverlay({ close: onClose, shortcuts: NO_SHORTCUTS, menu: panel })
  return (
    <>
      <div className="fixed inset-0 z-10" onClick={onClose} />
      <div ref={panel} role="dialog" aria-label="更多動作" data-panel="more" className={MOBILE_PANEL}>
        <MobileGroups
          groups={groups}
          renderTile={(id) => {
            const action = actions[id]
            return (
              <button
                key={id}
                type="button"
                {...MENU_ITEM}
                aria-label={action.label}
                disabled={!action.enabled}
                className={`${MOBILE_TILE} ${MARKED} border-none bg-tile text-ink disabled:cursor-default disabled:text-faint`}
                onClick={() => {
                  if (!KEEP_OPEN.includes(id)) onClose()
                  action.run()
                }}
              >
                <Icon name={action.icon} size={18} />
                {action.shortLabel ?? action.label}
              </button>
            )
          }}
        />
        <div className="flex-none border-t border-t-line p-1.5">
          <EditToolbarItem action={editToolbar} onClose={onClose} />
        </div>
      </div>
    </>
  )
}
