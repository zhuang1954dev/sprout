import type { EditLock } from '../core/model'

/** 「編輯時節點置中」的選項名稱與說明，畫布左下角與設定頁共用 */
export const EDIT_LOCK_OPTIONS: Record<EditLock, { name: string; description: string }> = {
  none: { name: '不鎖定', description: '編輯時依「聚焦節點的畫面移動」' },
  return: { name: '鎖定，結束後回到編輯前的畫面', description: '編輯時節點在中央，結束後恢復原本的大小和位置' },
  stay: { name: '鎖定，結束後停在編輯時的畫面', description: '編輯時節點在中央，結束後畫面不動' },
}
