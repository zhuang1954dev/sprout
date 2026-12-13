import { useEffect } from 'react'
import { Icon, type IconName } from './Icon'
import { panelBackdrop, panelClose, panelHeader, panelHeading, toolbarPanel } from './ui'

export interface MoreItem {
  icon: IconName
  label: string
  run: () => void
  title?: string
  disabled?: boolean
}

export interface MoreGroup {
  name: string
  items: MoreItem[]
}

export function MoreSheet({ groups, onClose }: { groups: MoreGroup[]; onClose: () => void }) {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onClose])

  return (
    <>
      <div className={panelBackdrop} onClick={onClose} />
      <div className={toolbarPanel} role="dialog" aria-label="更多">
        <div className={`flex ${panelHeader}`}>
          <span className={panelHeading}>更多</span>
          <button type="button" className={panelClose} onClick={onClose}>
            關閉
          </button>
        </div>
        <div className="flex flex-col gap-3 px-4 pt-2.5 pb-4">
          {groups.map((group) => (
            <div key={group.name} role="group" aria-label={group.name} className="flex flex-col gap-1.5">
              <span className="text-12 text-subtle">{group.name}</span>
              <div className="grid grid-cols-4 gap-2">
                {group.items.map((item) => (
                  <button
                    key={item.label}
                    type="button"
                    title={item.title}
                    className="flex h-17 min-w-0 cursor-pointer flex-col items-center justify-center gap-1.5 rounded-xl border-none bg-tile p-0 font-family-inherit text-12 text-ink-soft disabled:cursor-default disabled:text-faint"
                    disabled={item.disabled}
                    onClick={item.run}
                  >
                    <Icon name={item.icon} size={22} />
                    {item.label}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </>
  )
}
