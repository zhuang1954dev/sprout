/** 工具列與面板按鈕的共用外觀（不含留白與字級） */
export const toolbarButtonBase =
  'cursor-pointer rounded-sm border border-line bg-white font-family-inherit text-ink hover:enabled:bg-hover disabled:cursor-default disabled:border-line-soft disabled:text-faint aria-pressed:border-accent aria-pressed:bg-accent-soft'

export const toolbarButton = `${toolbarButtonBase} px-2.5 py-1 text-13`

/** 面板內可以選一個的文字選項 */
export const optionButton = `${toolbarButton} aria-pressed:ring-1 aria-pressed:ring-accent mobile:min-h-9 mobile:min-w-0 mobile:flex-[1_0_auto] mobile:px-1 mobile:py-0 mobile:whitespace-nowrap`

/** 面板內的一般按鈕 */
export const panelButton = `${toolbarButton} mobile:min-h-10`

/** 面板開啟時點旁邊關閉的透明遮罩 */
export const panelBackdrop = 'fixed inset-0 z-20'

/** 工具列下方（手機在上方）的面板 */
export const toolbarPanel =
  'absolute top-[calc(100%+--spacing(1.5))] right-3 z-21 flex flex-col rounded-md border border-line bg-white shadow-panel mobile:top-auto mobile:right-0 mobile:bottom-full mobile:left-0 mobile:max-h-[calc((var(--app-height,100vh)-100%)*0.6)] mobile:overflow-y-auto mobile:rounded-t-xl mobile:rounded-b-none mobile:border-x-0 mobile:border-b-0 mobile:shadow-panel-up'

/** 面板標題列（不含 display） */
export const panelHeader = 'items-center gap-1.5 border-b border-b-line-soft px-2.5 py-2 mobile:px-3 mobile:py-2.5'

export const panelHeading = 'flex-1 font-semibold'

/** 手機才顯示的「關閉」 */
export const panelClose = `${panelButton} hidden mobile:inline-block`

/** 側欄列表的一列（畫布、檔案、資料夾） */
export const rowClass = (current: boolean) =>
  `box-border flex min-h-9 w-full items-center gap-1 rounded-lg pl-2.5 mobile:min-h-11 ${
    current ? 'bg-sidebar-active font-semibold' : 'hover:bg-sidebar-hover'
  }`
export const rowButton =
  'flex min-w-0 flex-1 cursor-pointer flex-col items-start justify-center self-stretch border-none bg-transparent p-0 text-left font-inherit text-14 text-ink mobile:text-15'
