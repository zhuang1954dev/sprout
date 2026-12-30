import type { ReactNode, Ref } from 'react'
import { Icon } from './Icon'
import type { TitleDragHandlers } from './useTitleDrag'

interface Props {
  title: string
  onClose: () => void
  /** 手機底部面板量測蓋住畫布高度用 */
  ref: Ref<HTMLElement>
  /** 手機改為全螢幕，關閉按鈕顯示「完成」（備註） */
  fullScreenOnMobile?: boolean
  /** 標題列中、關閉按鈕前的控制項 */
  headerExtra?: ReactNode
  /** 面板識別（data-panel），例如編輯面板為 edit */
  panel?: string
  /** 點面板中可輸入區以外的地方時，焦點留在原處（編輯面板不讓節點編輯器失去焦點） */
  keepFocus?: boolean
  /** 只在桌面顯示 */
  desktopOnly?: boolean
  /** 桌面顯示關閉按鈕（右側欄有切換列時由切換列關閉）；手機一律顯示 */
  closable?: boolean
  /** 手機標題列以此取代標題文字（例如編輯中的「編輯／備註」切換） */
  mobileTitle?: ReactNode
  /** 桌面可以拖曳標題列（編輯面板） */
  titleDrag?: TitleDragHandlers
  children: ReactNode
}

/** 可以輸入的元素：點擊時照常取得焦點 */
const NATIVE_CONTROL = 'input, textarea, select, [contenteditable="true"]'

const BOTTOM_SHEET = 'mobile:absolute mobile:inset-x-0 mobile:bottom-0 mobile:z-21 mobile:rounded-t-xl mobile:max-h-[calc(var(--app-height,100vh)*0.6)] mobile:shadow-panel-up'
const FULL_SCREEN = 'mobile:fixed mobile:inset-x-0 mobile:top-[var(--app-top,0)] mobile:z-25 mobile:h-[var(--app-height,100vh)]'

/** 桌面填滿所在的欄位（兩個面板時上下並列；和樣式面板的高度比例為 3：2）；手機從底部展開或全螢幕 */
export function SidePanel({ title, onClose, ref, fullScreenOnMobile = false, headerExtra, panel, keepFocus = false, desktopOnly = false, closable = true, mobileTitle, titleDrag, children }: Props) {
  return (
    <aside
      ref={ref}
      aria-label={title}
      data-panel={panel}
      onMouseDown={keepFocus ? (e) => !(e.target as Element).closest(NATIVE_CONTROL) && e.preventDefault() : undefined}
      className={`flex min-h-0 w-full flex-3 flex-col bg-white not-first:border-t not-first:border-t-line-soft mobile:w-auto ${
        desktopOnly ? 'mobile:hidden' : fullScreenOnMobile ? FULL_SCREEN : BOTTOM_SHEET
      }`}
    >
      <div
        {...titleDrag}
        className={`flex h-12 flex-none items-center justify-between border-b border-b-divider pr-2 pl-4 ${
          titleDrag ? 'cursor-move touch-none select-none mobile:cursor-auto mobile:touch-auto' : ''
        }`}
      >
        <span className={`text-15 font-semibold ${mobileTitle ? 'mobile:hidden' : ''}`}>{title}</span>
        {mobileTitle && <span className="hidden mobile:contents">{mobileTitle}</span>}
        <span className="flex-1" />
        {headerExtra}
        <span className={closable ? 'contents' : 'hidden mobile:contents'}>
          <button
            type="button"
            aria-label={fullScreenOnMobile ? '完成' : '關閉面板'}
            title="關閉（Esc）"
            className={`flex size-9 cursor-pointer items-center justify-center rounded-lg border-none bg-transparent p-0 text-icon hover:bg-hover mobile:size-11 ${
              fullScreenOnMobile ? 'mobile:w-auto' : ''
            }`}
            onMouseDown={(e) => e.preventDefault()}
            onClick={onClose}
          >
            <span className={fullScreenOnMobile ? 'mobile:hidden' : ''}>
              <Icon name="close" size={18} />
            </span>
            {fullScreenOnMobile && <span className="hidden px-2 font-family-inherit text-15 font-semibold text-accent-strong mobile:inline">完成</span>}
          </button>
        </span>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto">{children}</div>
    </aside>
  )
}
