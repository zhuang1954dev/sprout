/** 面板在編輯的節點（或關聯線的標籤）旁邊：結果顯示在節點上，面板只有打字區 */
export type BesideSide = 'nodeRight' | 'nodeBelow'

/** 編輯面板的位置：節點旁邊，固定在左側、右側、下方，或浮動（可以拖到任何位置） */
export type PanelPosition = BesideSide | 'left' | 'right' | 'bottom' | 'floating'

/** 打字區與結果的排列：左右、上下、只有打字區、只有結果 */
export type PanelMode = 'sideBySide' | 'stacked' | 'source' | 'render'

/** 編輯方式：一張卡片就是一種完整的方式；手機的面板固定全螢幕，只使用 mode */
export interface EditWay {
  position: PanelPosition
  mode: PanelMode
}

/** 節點旁邊的兩張卡片；整張 Markdown 沒有單一節點，不提供 */
export const BESIDE_TITLE = '面板在節點旁邊，結果顯示在節點上'
export const BESIDE_SIDES: readonly { position: BesideSide; title: string }[] = [
  { position: 'nodeRight', title: '在節點右邊' },
  { position: 'nodeBelow', title: '在節點下方' },
]

export const isBeside = (position: PanelPosition): position is BesideSide => BESIDE_SIDES.some((item) => item.position === position)

/** 其他卡片的分組與順序 */
export const PANEL_POSITIONS: readonly { position: Exclude<PanelPosition, BesideSide>; title: string }[] = [
  { position: 'left', title: '面板在畫面左側' },
  { position: 'right', title: '面板在畫面右側' },
  { position: 'bottom', title: '面板在畫面下方' },
  { position: 'floating', title: '面板可以拖到任何位置' },
]

/** 電腦每一組、手機全部的卡片順序 */
export const DESKTOP_MODES: readonly PanelMode[] = ['sideBySide', 'stacked', 'source', 'render']
export const MOBILE_MODES: readonly PanelMode[] = ['source', 'stacked', 'sideBySide', 'render']

/** title 為卡片的文字，short 用在設定頁的一行摘要，caption 為手機卡片的說明 */
export const PANEL_MODE_TEXT: Record<PanelMode, { title: string; short: string; caption: string }> = {
  sideBySide: { title: '打字區在左，結果在右', short: '打字區在左', caption: '同時看到兩邊，每一行較短' },
  stacked: { title: '打字區在上，結果在下', short: '打字區在上', caption: '同時看到兩邊，每一行較長' },
  source: { title: '只有打字區', short: '只有打字區', caption: '看不到結果，打字的空間最大' },
  render: { title: '只有結果', short: '只有結果', caption: '不能打字，用來檢查完成後的樣子' },
}

/**
 * 沒有選過的部分使用預設：電腦在右側、打字區在左結果在右，手機只有打字區。
 * 手機的「只有結果」不記住（見 rememberedWay），resultOnly 為這次編輯中選了它
 */
export function resolveEditWay(saved: Partial<EditWay>, mobile: boolean, resultOnly = false): EditWay {
  const position = saved.position ?? 'right'
  if (!mobile) return { position, mode: isBeside(position) ? 'source' : (saved.mode ?? 'sideBySide') }
  return { ...resolveMobile(saved, resultOnly), position: 'right' }
}

function resolveMobile(saved: Partial<EditWay>, resultOnly: boolean): Pick<EditWay, 'mode'> {
  if (resultOnly) return { mode: 'render' }
  return { mode: saved.mode && saved.mode !== 'render' ? saved.mode : 'source' }
}

/** 選擇後要記住的部分：手機選「只有結果」時維持上一張可以打字的卡片，下次編輯可以直接打字；面板移到節點旁邊後只有打字區，再移到其他位置時內容不變 */
export function rememberedWay(saved: Partial<EditWay>, patch: Partial<EditWay>, mobile: boolean): Partial<EditWay> {
  if (mobile && patch.mode === 'render') return saved
  return { ...saved, ...patch, ...(patch.position && isBeside(patch.position) && { mode: 'source' }) }
}

/** 目前的選擇寫成一行，例如「面板在畫面右側，打字區在左」「面板在節點右邊」；手機沒有位置 */
export function describeEditWay({ position, mode }: EditWay, mobile: boolean): string {
  const text = PANEL_MODE_TEXT[mode]
  if (mobile) return text.title
  const beside = BESIDE_SIDES.find((item) => item.position === position)
  if (beside) return `面板${beside.title}`
  return `${PANEL_POSITIONS.find((item) => item.position === position)!.title}，${text.short}`
}

/** 只有一邊可以打字時，游標固定的一邊與說明；兩邊都可以打字時為 null */
export function focusLock({ position, mode }: EditWay): { side: 'panel' | 'node'; message: string } | null {
  if (isBeside(position)) return { side: 'panel', message: '面板在節點旁邊時只能在面板打字，焦點固定在編輯面板' }
  if (mode === 'render') return { side: 'node', message: '只有結果時不能在面板打字，焦點固定在節點' }
  return null
}

/** 面板在節點旁邊時只有打字區，不能換顯示的內容；回傳說明，可以換時為 null */
export const modeLock = ({ position }: EditWay): string | null =>
  isBeside(position) ? '面板在節點旁邊時不能換顯示方式，請先按「編輯方式」換到其他位置' : null

export const BESIDE_MAXIMIZE_MESSAGE = '面板在節點旁邊時不能放大，請先按「編輯方式」換到其他位置'
