import type { SettingsRemote } from './remote'

/** 可同步的個人設定 */
export interface SyncedSettingsStore<T> {
  getState(): T
  subscribe(listener: () => void): () => void
  /** 比目前的新才套用 */
  applyRemote(settings: T): void
}

/** 一份個人設定和雲端比對的方式 */
export interface SettingsRule<T> {
  parse(value: unknown): T | undefined
  /** 本機調整過，需要和雲端比對 */
  isChanged(local: T): boolean
  /** 要寫入雲端的內容；雲端已是最新時回傳 undefined */
  toUpload(local: T, saved: T | undefined): T | undefined
}

type NetworkEvents = Pick<Window, 'addEventListener' | 'removeEventListener'>

/**
 * 個人設定與雲端同步，比對方式由 rule 決定。
 * 本機較新時上傳；離線時上傳失敗，等上線或收到雲端資料時再送。回傳停止同步的函式。
 */
export function connectSettings<T>(
  store: SyncedSettingsStore<T>,
  remote: SettingsRemote<T>,
  rule: SettingsRule<T>,
  events: NetworkEvents = window,
): () => void {
  let running = false
  let again = false

  const upload = async () => {
    if (running) {
      again = true
      return
    }
    running = true
    try {
      do {
        again = false
        const local = store.getState()
        if (!rule.isChanged(local)) continue
        await remote.update((current) => rule.toUpload(local, rule.parse(current)))
      } while (again)
    } catch {
      // 離線或寫入失敗：保留本機設定，之後再送
    } finally {
      running = false
    }
  }

  const unsubscribe = store.subscribe(() => void upload())
  const unwatch = remote.watch(
    (value) => {
      const settings = rule.parse(value)
      if (settings) store.applyRemote(settings)
      void upload()
    },
    () => undefined,
  )
  const onOnline = () => void upload()
  events.addEventListener('online', onOnline)

  return () => {
    unsubscribe()
    unwatch()
    events.removeEventListener('online', onOnline)
  }
}

/** 整份設定以修改時間（updatedAt）較晚的為準（快捷鍵、色票、備註類型、動畫） */
export function connectSettingsSync<T extends { updatedAt: number }>(
  store: SyncedSettingsStore<T>,
  remote: SettingsRemote<T>,
  parse: (value: unknown) => T | undefined,
  events?: NetworkEvents,
): () => void {
  return connectSettings(
    store,
    remote,
    {
      parse,
      isChanged: (local) => local.updatedAt !== 0,
      toUpload: (local, saved) => (saved && saved.updatedAt >= local.updatedAt ? undefined : local),
    },
    events,
  )
}
