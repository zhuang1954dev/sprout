import type { ToolbarLayouts } from '../core/actionLayout'
import type { AnimationSettings } from '../core/animation'
import type { Folder, MindFile } from '../core/model'
import type { NoteTypeSettings } from '../core/noteTypes'
import type { Palette } from '../core/palette'
import type { ShortcutSettings } from '../core/shortcuts'

export interface FileSummary {
  id: string
  title: string
  updatedAt: number
  folderId?: string
  pinned?: boolean
}

export interface Asset {
  id: string
  fileId: string
  blob: Blob
  updatedAt: number
}

export interface MindStorage {
  /** 依更新時間由新到舊排序 */
  listFiles(): Promise<FileSummary[]>
  getFile(id: string): Promise<MindFile | undefined>
  saveFile(file: MindFile): Promise<void>
  /** 一併刪除該檔案的圖片 */
  deleteFile(id: string): Promise<void>
  saveAsset(asset: Asset): Promise<void>
  getAsset(id: string): Promise<Asset | undefined>
}

/** 資料夾；同步版本中 saveFolder 記為待上傳，deleteFolder 留下待送出的刪除 */
export interface FolderStorage {
  listFolders(): Promise<Folder[]>
  saveFolder(folder: Folder): Promise<void>
  deleteFolder(id: string): Promise<void>
}

/** 上次操作紀錄：只存在本機，不同步 */
export interface LastSession {
  fileId: string
  canvasId: string
  selectedId: string | null
  /** 畫面中心對應的心智圖座標 */
  center: { x: number; y: number }
  scale: number
}

export interface LastSessionStorage {
  getLastSession(): Promise<LastSession | undefined>
  saveLastSession(session: LastSession): Promise<void>
}

/** 快捷鍵設定 */
export interface ShortcutSettingsStorage {
  getShortcutSettings(): Promise<ShortcutSettings | undefined>
  saveShortcutSettings(settings: ShortcutSettings): Promise<void>
}

/** 色票 */
export interface PaletteStorage {
  getPalette(): Promise<Palette | undefined>
  savePalette(palette: Palette): Promise<void>
}

/** 動畫設定 */
export interface AnimationStorage {
  getAnimation(): Promise<AnimationSettings | undefined>
  saveAnimation(settings: AnimationSettings): Promise<void>
}

/** 動作列的排列 */
export interface ToolbarStorage {
  getToolbar(): Promise<ToolbarLayouts | undefined>
  saveToolbar(layouts: ToolbarLayouts): Promise<void>
}

/** 備註類型設定 */
export interface NoteTypeStorage {
  getNoteTypes(): Promise<NoteTypeSettings | undefined>
  saveNoteTypes(settings: NoteTypeSettings): Promise<void>
}

export interface SyncRecord {
  fileId: string
  /** 上次同步時的版本；還沒同步過時沒有 */
  base?: MindFile
  /** 有還沒上傳的修改 */
  pending: boolean
  /** 本機已刪除，還沒通知雲端 */
  deleted: boolean
}

/** 同步模組使用：saveFile 與 saveAsset 會記為待上傳，deleteFile 會留下待送出的刪除 */
export interface SyncStorage {
  listSyncRecords(): Promise<SyncRecord[]>
  /** 記錄上次同步的版本；本機檔案與它相同時不再待上傳 */
  markSynced(file: MindFile): Promise<void>
  /** 移除檔案、它的圖片與同步紀錄（雲端已刪除，或本機的刪除已送出） */
  forget(fileId: string): Promise<void>
  /** 存入從雲端下載的圖片，不記為待上傳 */
  saveSyncedAsset(asset: Asset): Promise<void>
  /** 還沒上傳的圖片 ID */
  listPendingAssets(): Promise<string[]>
  markAssetUploaded(id: string): Promise<void>
}

export interface FolderSyncRecord {
  folderId: string
  /** 上次同步時的版本；還沒同步過時沒有 */
  base?: Folder
  /** 有還沒上傳的修改 */
  pending: boolean
  /** 本機已刪除，還沒通知雲端 */
  deleted: boolean
}

/** 資料夾同步使用 */
export interface FolderSyncStorage {
  listFolderSyncRecords(): Promise<FolderSyncRecord[]>
  /** 記錄上次同步的版本；本機資料夾與它相同時不再待上傳 */
  markFolderSynced(folder: Folder): Promise<void>
  /** 移除資料夾與它的同步紀錄（雲端已刪除，或本機的刪除已送出） */
  forgetFolder(id: string): Promise<void>
}
