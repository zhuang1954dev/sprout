import type { RefObject } from 'react'
import type { ActionGroup, NodeActionId } from '../../core/actionLayout'
import { groupColumns } from '../../core/actionLayout'
import { Icon } from '../Icon'
import { NO_SHORTCUTS, useOverlay } from '../page/overlays'
import { Popover } from '../page/Popover'
import { PopoverItem } from '../page/PopoverItem'
import type { ItemAction } from './useItemActions'

interface Props {
  groups: ActionGroup[]
  actions: Record<NodeActionId, ItemAction>
  onClose: () => void
}

/** 電腦的「⋯」：兩欄的動作清單，右邊顯示快捷鍵 */
export function DesktopMore({ groups, actions, onClose, anchor }: Props & { anchor: RefObject<HTMLElement | null> }) {
  return (
    <Popover label="更多動作" anchor={anchor} placement="below" gap={8} className="w-120" list onClose={onClose}>
      <div data-panel="more" className="grid grid-cols-2 gap-x-1">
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
    </Popover>
  )
}

/** 手機的「更多」：在動作列上方依分組排成方塊；上移、下移可以連續按 */
const KEEP_OPEN: readonly NodeActionId[] = ['moveUp', 'moveDown']

export function MobileMore({ groups, actions, onClose }: Props) {
  useOverlay({ close: onClose, shortcuts: NO_SHORTCUTS })
  return (
    <>
      <div className="fixed inset-0 z-10" onClick={onClose} />
      <div
        role="dialog"
        aria-label="更多動作"
        data-panel="more"
        className="absolute inset-x-0 bottom-[calc(100%+--spacing(2.5))] z-11 box-border grid max-h-[calc(var(--app-height,100vh)-100px)] touch-pan-y gap-1.5 overflow-y-auto rounded-xl border border-line bg-white p-2.5 text-ink shadow-panel"
      >
        {groups.map((group) => (
          <section key={group.name} role="group" aria-label={group.name} className="flex items-center gap-1">
            <h3 className="m-0 w-15.5 flex-none text-12 font-normal text-subtle">{group.name}</h3>
            <div className="grid min-w-0 flex-1 grid-cols-4 gap-1.25">
              {group.actions.map((id) => {
                const action = actions[id]
                return (
                  <button
                    key={id}
                    type="button"
                    aria-label={action.label}
                    disabled={!action.enabled}
                    className="flex h-12.5 min-w-0 cursor-pointer flex-col items-center justify-center gap-0.5 rounded-lg border-none bg-tile p-0 font-family-inherit text-11 whitespace-nowrap text-ink disabled:cursor-default disabled:text-faint"
                    onClick={() => {
                      if (!KEEP_OPEN.includes(id)) onClose()
                      action.run()
                    }}
                  >
                    <Icon name={action.icon} size={18} />
                    {action.shortLabel ?? action.label}
                  </button>
                )
              })}
            </div>
          </section>
        ))}
      </div>
    </>
  )
}
