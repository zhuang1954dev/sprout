/** 編輯面板的位置：固定在左側、右側、下方，或浮動（可以拖到任何位置） */
export type PanelPosition = 'left' | 'right' | 'bottom' | 'floating'

/** 打字區與結果的排列：左右、上下、只有打字區、只有結果 */
export type PanelMode = 'sideBySide' | 'stacked' | 'source' | 'render'

/** 編輯方式：一張卡片就是一種完整的方式；手機的面板固定全螢幕，只使用 mode */
export interface EditWay {
  position: PanelPosition
  mode: PanelMode
}

/** 卡片的分組與順序 */
export const PANEL_POSITIONS: readonly { position: PanelPosition; title: string }[] = [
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
  if (!mobile) return { position, mode: saved.mode ?? 'sideBySide' }
  if (resultOnly) return { position, mode: 'render' }
  return { position, mode: saved.mode && saved.mode !== 'render' ? saved.mode : 'source' }
}

/** 選擇後要記住的部分：手機選「只有結果」時維持上一張可以打字的卡片，下次編輯可以直接打字 */
export function rememberedWay(saved: Partial<EditWay>, patch: Partial<EditWay>, mobile: boolean): Partial<EditWay> {
  return mobile && patch.mode === 'render' ? saved : { ...saved, ...patch }
}

/** 目前的選擇寫成一行，例如「面板在畫面右側，打字區在左」；手機沒有位置 */
export function describeEditWay({ position, mode }: EditWay, mobile: boolean): string {
  const text = PANEL_MODE_TEXT[mode]
  if (mobile) return text.title
  return `${PANEL_POSITIONS.find((item) => item.position === position)!.title}，${text.short}`
}
