import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { CSSProperties, PointerEvent, ReactNode, RefObject } from 'react'
import type { ActionDevice, NodeActionId } from '../../core/actionLayout'
import { insertIndexAt, moreGroups, placeAction } from '../../core/actionLayout'
import type { Point } from '../../core/viewport'
import { Icon } from '../Icon'
import { isMobile } from '../mobile'
import { ActionButton } from '../page/ActionButton'
import { NO_SHORTCUTS, useOverlay } from '../page/overlays'
import { usePointerDrag } from '../page/usePointerDrag'
import { BAR, DESKTOP, MobileRow } from './ActionBar'
import { MOBILE_PANEL, MOBILE_TILE, MobileGroups } from './MoreActions'
import { useToolbar, useToolbarStore } from './toolbarContext'
import type { ItemAction, ItemActions } from './useItemActions'

/** 指標離工具列多近時算在工具列上 */
const DROP_MARGIN = 16
/** 可以加入的動作與工具列的距離、與畫面邊緣的距離 */
const TRAY_GAP = 26
const TRAY_MARGIN = 16

/** 工具列上的按鈕加上這個屬性，用來計算插入的位置；拖曳中的那一個不加 */
const ITEM_ATTRIBUTE = 'data-bar-item'

const GRAB = 'cursor-grab touch-manipulation select-none [-webkit-touch-callout:none]'
const BAR_ITEM =
  'box-border flex h-9 flex-none items-center gap-1.75 rounded-lg px-2.75 font-family-inherit text-14 whitespace-nowrap mobile:h-13.5 mobile:flex-col mobile:justify-center mobile:gap-0.5 mobile:text-12'
const CHIP = 'box-border flex h-9 flex-none items-center gap-2 rounded-lg border px-3 font-family-inherit text-14 whitespace-nowrap'
/** 拖曳中的動作原本的位置 */
const LIFTED = 'border border-dashed border-faint bg-transparent text-faint'

const labelOf = ({ label, shortLabel }: ItemAction) => (isMobile() ? (shortLabel ?? label) : label)

interface Props {
  actions: ItemActions
  /** 工具列目前的位置與畫布大小；改變時重新放置可以加入的動作 */
  position: string
  /** 拖曳開始與結束；拖曳中工具列的位置要固定，插入的位置才不會跟著移動 */
  onDragChange: (dragging: boolean) => void
}

/** 編輯工具列：工具列留在原位，拖曳加入、換位置、移除動作；按按鈕不執行動作 */
export function ToolbarEditor({ actions, position, onDragChange }: Props) {
  const mobile = isMobile()
  const device: ActionDevice = mobile ? 'mobile' : 'desktop'
  const store = useToolbarStore()
  const ids = useToolbar()[device].actions
  const bar = useRef<HTMLDivElement>(null)
  const row = useRef<HTMLDivElement>(null)
  const { finish } = actions.toolbar
  useOverlay({ close: finish, shortcuts: NO_SHORTCUTS })

  /** 在工具列上時為插入的位置；離開工具列為 null */
  const indexAt = (point: Point): number | null => {
    if (!bar.current) return null
    const { left, right, top, bottom } = bar.current.getBoundingClientRect()
    const inside =
      point.x >= left - DROP_MARGIN && point.x <= right + DROP_MARGIN && point.y >= top - DROP_MARGIN && point.y <= bottom + DROP_MARGIN
    if (!inside) return null
    return insertIndexAt(
      point,
      [...bar.current.querySelectorAll(`[${ITEM_ATTRIBUTE}]`)].map((element) => element.getBoundingClientRect()),
    )
  }
  const { drag, start } = usePointerDrag<NodeActionId, number>({
    targetAt: indexAt,
    onDrop: (id, index) => store.setBar(device, placeAction(ids, id, index)),
    scroller: row,
    axis: 'x',
  })
  const dragging = drag !== null
  useEffect(() => {
    onDragChange(dragging)
    return () => onDragChange(false)
  }, [dragging, onDragChange])

  const lifted = drag?.item
  /** 拖出工具列時按鈕仍留在畫面結構中（隱藏），觸控的事件才不會中斷 */
  const shown = lifted && (drag.target !== null || !ids.includes(lifted)) ? placeAction(ids, lifted, drag.target) : ids
  const down = (id: NodeActionId) => (e: PointerEvent) => start(id, e)
  const items = shown.map((id) => {
    const action = actions.node[id]
    const tone =
      id !== lifted
        ? 'border-none bg-transparent text-ink hover:bg-hover'
        : drag?.target === null
          ? 'hidden'
          : 'border-2 border-dashed border-accent bg-accent-soft [&>*]:invisible'
    return (
      <button
        key={id}
        type="button"
        aria-label={action.label}
        title={action.label}
        className={`${BAR_ITEM} ${GRAB} ${tone}`}
        {...(id === lifted ? {} : { [ITEM_ATTRIBUTE]: id })}
        onPointerDown={down(id)}
      >
        <Icon name={action.icon} size={18} />
        <span>{labelOf(action)}</span>
      </button>
    )
  })
  const more = <ActionButton icon="more" label={mobile ? '更多' : '更多動作'} layout={mobile ? 'stack' : 'icon'} disabled onClick={() => {}} />
  const done = <ActionButton label="完成" primary onClick={finish} />
  const trayProps = { ids, actions: actions.node, lifted, onDown: down }

  return (
    <>
      <div data-toolbar-backdrop className="fixed inset-0 bg-backdrop" />
      {mobile ? <MobileTray {...trayProps} done={done} /> : <DesktopTray {...trayProps} anchor={bar} position={position} hold={dragging} />}
      <div ref={bar} role="toolbar" aria-label="編輯工具列" className={`${BAR} relative border-accent! ring-1 ring-accent ${mobile ? '' : DESKTOP}`}>
        {mobile ? (
          <MobileRow ref={row} fixed={more}>
            {items}
          </MobileRow>
        ) : (
          <>
            {items}
            {more}
            <span className="mx-1 h-5.5 w-px flex-none self-center bg-line" />
            {done}
          </>
        )}
      </div>
      {drag && (
        <span
          className={`${CHIP} pointer-events-none fixed z-12 -translate-1/2 -rotate-3 border-accent bg-white text-ink shadow-ghost`}
          style={{ left: drag.x, top: drag.y }}
        >
          <Icon name={actions.node[drag.item].icon} size={18} />
          {labelOf(actions.node[drag.item])}
        </span>
      )}
    </>
  )
}

interface TrayProps {
  /** 已經在工具列上的動作 */
  ids: readonly NodeActionId[]
  actions: Record<NodeActionId, ItemAction>
  /** 拖曳中的動作 */
  lifted: NodeActionId | undefined
  onDown: (id: NodeActionId) => (e: PointerEvent) => void
}

/** 電腦：可以加入的動作，在工具列下方（放不下時在上方） */
function DesktopTray({ ids, actions, lifted, onDown, anchor, position, hold }: TrayProps & { anchor: RefObject<HTMLElement | null>; position: string; hold: boolean }) {
  const tray = useRef<HTMLDivElement>(null)
  const [place, setPlace] = useState<{ above: boolean; style: CSSProperties }>({ above: false, style: { visibility: 'hidden' } })
  // 工具列換位置、變寬後跟著移動；拖曳中不動
  useLayoutEffect(() => {
    if (hold || !anchor.current || !tray.current) return
    const rect = anchor.current.getBoundingClientRect()
    const { offsetWidth: width, scrollHeight: height } = tray.current
    const room = { above: rect.top - TRAY_GAP - TRAY_MARGIN, below: window.innerHeight - rect.bottom - TRAY_GAP - TRAY_MARGIN }
    const above = height > room.below && room.above > room.below
    const centered = rect.left + (rect.width - width) / 2
    const left = Math.max(TRAY_MARGIN, Math.min(centered, window.innerWidth - width - TRAY_MARGIN))
    const style = above
      ? { left, bottom: window.innerHeight - rect.top + TRAY_GAP, maxHeight: room.above }
      : { left, top: rect.bottom + TRAY_GAP, maxHeight: room.below }
    setPlace({ above, style })
  }, [ids, anchor, position, hold])
  return (
    <div
      ref={tray}
      role="group"
      aria-label="可以加入的動作"
      data-panel="toolbar"
      className="fixed box-border grid w-167.5 max-w-[calc(100vw-32px)] touch-pan-y gap-2 overflow-y-auto rounded-xl border border-line bg-white p-3.5 text-ink shadow-panel"
      style={place.style}
    >
      <p className="m-0 mb-1 text-12 text-muted">
        <span className="mr-3">可以加入的動作</span>拖到{place.above ? '下方' : '上方'}工具列加入；從工具列拖出來就是移除
      </p>
      {moreGroups(ids).map((group) => (
        <section key={group.name} role="group" aria-label={group.name} className="flex">
          <h3 className="m-0 flex h-9 w-21 flex-none items-center text-13 font-normal text-subtle">{group.name}</h3>
          <div className="flex min-w-0 flex-wrap gap-2">
            {group.actions.map((id) => (
              <button
                key={id}
                type="button"
                className={`${CHIP} ${GRAB} ${id === lifted ? LIFTED : 'border-line bg-white text-ink hover:bg-hover'}`}
                onPointerDown={onDown(id)}
              >
                <Icon name={actions[id].icon} size={18} />
                {actions[id].label}
              </button>
            ))}
          </div>
        </section>
      ))}
    </div>
  )
}

/** 手機：可以加入的動作，在底部的工具列上方 */
function MobileTray({ ids, actions, lifted, onDown, done }: TrayProps & { done: ReactNode }) {
  return (
    <div role="group" aria-label="可以加入的動作" data-panel="toolbar" className={MOBILE_PANEL}>
      <div className="flex h-12.5 flex-none items-center border-b border-b-line pr-1.5 pl-4">
        <span className="min-w-0 flex-1 text-15">編輯工具列</span>
        {done}
      </div>
      <p className="m-0 flex-none px-3 pt-2.5 text-13 text-muted">拖到下方加入；從下方拖出來就是移除</p>
      <MobileGroups
        groups={moreGroups(ids)}
        renderTile={(id) => (
          <button
            key={id}
            type="button"
            aria-label={actions[id].label}
            className={`${MOBILE_TILE} ${GRAB} ${id === lifted ? LIFTED : 'border-none bg-tile text-ink'}`}
            onPointerDown={onDown(id)}
          >
            <Icon name={actions[id].icon} size={18} />
            {labelOf(actions[id])}
          </button>
        )}
      />
    </div>
  )
}
