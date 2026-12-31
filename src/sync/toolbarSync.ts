import type { ToolbarLayouts } from '../core/actionLayout'
import { mergeToolbar, parseToolbar } from '../core/actionLayout'
import type { SettingsRemote } from './remote'
import type { SyncedSettingsStore } from './settingsSync'
import { connectSettings } from './settingsSync'

/** 動作列的排列與雲端同步：電腦與手機分開比對，只更新修改時間較晚的那一份（ADR 0018）。回傳停止同步的函式 */
export function connectToolbarSync(
  store: SyncedSettingsStore<ToolbarLayouts>,
  remote: SettingsRemote<ToolbarLayouts>,
  events?: Pick<Window, 'addEventListener' | 'removeEventListener'>,
): () => void {
  return connectSettings(
    store,
    remote,
    {
      parse: parseToolbar,
      isChanged: ({ desktop, mobile }) => desktop.updatedAt !== 0 || mobile.updatedAt !== 0,
      toUpload: (local, saved) => {
        if (!saved) return local
        const merged = mergeToolbar(saved, local)
        return merged === saved ? undefined : merged
      },
    },
    events,
  )
}
