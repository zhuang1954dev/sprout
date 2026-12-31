import { useRef, useState } from 'react'
import type { ReactNode, Ref } from 'react'
import { moreGroups } from '../../core/actionLayout'
import { isMobile } from '../mobile'
import { ActionButton } from '../page/ActionButton'
import { DesktopMore, MobileMore } from './MoreActions'
import { useToolbar } from './toolbarContext'
import type { ItemAction, ItemActions } from './useItemActions'

/** 滑鼠停留時的說明：附上目前設定的按鍵 */
const titleOf = ({ label, keys }: ItemAction) => (keys ? `${label}（${keys}）` : label)

export const BAR = 'box-border flex rounded-xl border border-line bg-white p-1 text-ink shadow-panel'
/** 電腦：放不下時換到下一列 */
export const DESKTOP = 'w-max max-w-full flex-wrap gap-0.5'

interface BarButtonProps {
  action: ItemAction
  /** 主要的動作：電腦為主色底、手機為淺色底 */
  primary?: boolean
  onRun?: () => void
}

function BarButton({ action, primary, onRun }: BarButtonProps) {
  return (
    <ActionButton
      icon={action.icon}
      label={action.label}
      shortLabel={action.shortLabel}
      title={titleOf(action)}
      layout="stack"
      primary={primary && !action.pressed && !isMobile()}
      active={action.pressed || (primary && isMobile())}
      disabled={!action.enabled}
      onClick={() => {
        onRun?.()
        action.run()
      }}
    />
  )
}

/** 手機的動作：放不下時左右滑動，fixed 固定在最右邊 */
export function MobileRow({ children, fixed, ref }: { children: ReactNode; fixed?: ReactNode; ref?: Ref<HTMLDivElement> }) {
  return (
    <>
      <div
        ref={ref}
        className="grid min-w-0 flex-5 touch-pan-x auto-cols-[minmax(max-content,1fr)] grid-flow-col overflow-x-auto [scrollbar-width:none] [&>button]:min-w-13 [&>button]:px-0.5"
      >
        {children}
      </div>
      {fixed && <div className="flex min-w-13 flex-1">{fixed}</div>}
    </>
  )
}

/** 選取節點的動作列：依排列顯示，其他動作在最右邊的「⋯」（手機為「更多」） */
export function NodeActionBar({ actions }: { actions: ItemActions }) {
  const bar = useRef<HTMLDivElement>(null)
  const moreButton = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  const close = () => setOpen(false)
  const mobile = isMobile()
  const ids = useToolbar()[mobile ? 'mobile' : 'desktop'].actions
  /** 樣式、標籤或手機的「更多」開著時，標示改到那一個按鈕 */
  const marked = actions.node.style.pressed || actions.node.tag.pressed || (mobile && open)
  const buttons = ids.map((id) => <BarButton key={id} action={actions.node[id]} primary={id === 'edit' && !marked} onRun={close} />)
  const more = (
    <ActionButton ref={moreButton} icon="more" label={mobile ? '更多' : '更多動作'} layout={mobile ? 'stack' : 'icon'} active={open} expanded={open} onClick={() => setOpen(!open)} />
  )
  const moreProps = { groups: moreGroups(ids), actions: actions.node, editToolbar: actions.toolbar.edit, onClose: close }
  return (
    <>
      {open && mobile && <MobileMore {...moreProps} />}
      <div ref={bar} role="toolbar" aria-label="節點動作" className={`${BAR} ${mobile ? 'relative z-11' : DESKTOP}`} onMouseDown={(e) => e.preventDefault()}>
        {mobile ? (
          <MobileRow fixed={more}>{buttons}</MobileRow>
        ) : (
          <>
            {buttons}
            {more}
          </>
        )}
      </div>
      {open && !mobile && <DesktopMore {...moreProps} anchor={moreButton} bar={bar} />}
    </>
  )
}

/** 選取關聯線的動作列：固定三個動作，沒有「⋯」 */
export function RelationActionBar({ actions }: { actions: ItemActions }) {
  const { edit, style, delete: remove } = actions.relation
  return (
    <div role="toolbar" aria-label="關聯線動作" className={`${BAR} mobile:w-auto ${DESKTOP}`} onMouseDown={(e) => e.preventDefault()}>
      <BarButton action={edit} />
      <BarButton action={style} />
      <BarButton action={remove} />
    </div>
  )
}
