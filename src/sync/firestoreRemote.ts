import {
  Bytes,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  runTransaction,
  setDoc,
  where,
  writeBatch,
  type Firestore,
} from 'firebase/firestore'
import type { Folder, MindFile } from '../core/model'
import type { NoteTypeSettings } from '../core/noteTypes'
import type { ToolbarLayouts } from '../core/actionLayout'
import type { AnimationSettings } from '../core/animation'
import type { Palette } from '../core/palette'
import type { ShortcutSettings } from '../core/shortcuts'
import type { FolderChange, FolderRemote, RemoteChange, RemoteStore, SettingsRemote, ShortcutRemote } from './remote'

interface AssetDoc {
  fileId: string
  type: string
  data: Bytes
  updatedAt: number
}

/** 資料放在 users/{uid}/files 與 users/{uid}/assets */
export function createFirestoreRemote(db: Firestore, uid: string): RemoteStore {
  const files = collection(db, 'users', uid, 'files')
  const assets = collection(db, 'users', uid, 'assets')
  return {
    watchFiles(onChange, onError) {
      return onSnapshot(
        files,
        (snapshot) => {
          const changes = snapshot.docChanges().map(
            (change): RemoteChange =>
              change.type === 'removed'
                ? { type: 'deleted', id: change.doc.id }
                : { type: 'saved', file: change.doc.data() as MindFile },
          )
          onChange(changes)
        },
        onError,
      )
    },
    updateFile: (id, update) =>
      runTransaction(db, async (transaction) => {
        const ref = doc(files, id)
        const snapshot = await transaction.get(ref)
        const next = update(snapshot.exists() ? (snapshot.data() as MindFile) : undefined)
        if (next) transaction.set(ref, next)
        return next
      }),
    async deleteFile(id) {
      const batch = writeBatch(db)
      batch.delete(doc(files, id))
      for (const asset of (await getDocs(query(assets, where('fileId', '==', id)))).docs) batch.delete(asset.ref)
      await batch.commit()
    },
    async saveAsset(asset) {
      const data: AssetDoc = {
        fileId: asset.fileId,
        type: asset.blob.type,
        data: Bytes.fromUint8Array(new Uint8Array(await asset.blob.arrayBuffer())),
        updatedAt: asset.updatedAt,
      }
      await setDoc(doc(assets, asset.id), data)
    },
    async getAsset(id) {
      const snapshot = await getDoc(doc(assets, id))
      if (!snapshot.exists()) return undefined
      const data = snapshot.data() as AssetDoc
      const blob = new Blob([new Uint8Array(data.data.toUint8Array())], { type: data.type })
      return { id, fileId: data.fileId, blob, updatedAt: data.updatedAt }
    },
  }
}

/** 資料夾放在 users/{uid}/folders，一個資料夾一份文件 */
export function createFirestoreFolderRemote(db: Firestore, uid: string): FolderRemote {
  const folders = collection(db, 'users', uid, 'folders')
  return {
    watchFolders: (onChange, onError) =>
      onSnapshot(
        folders,
        (snapshot) =>
          onChange(
            snapshot.docChanges().map(
              (change): FolderChange =>
                change.type === 'removed' ? { type: 'deleted', id: change.doc.id } : { type: 'saved', id: change.doc.id, folder: change.doc.data() },
            ),
          ),
        onError,
      ),
    updateFolder: (id, update) =>
      runTransaction(db, async (transaction) => {
        const ref = doc(folders, id)
        const snapshot = await transaction.get(ref)
        const next: Folder | undefined = update(snapshot.exists() ? snapshot.data() : undefined)
        if (next) transaction.set(ref, next)
        return next
      }),
    deleteFolder: (id) => deleteDoc(doc(folders, id)),
  }
}

/** 個人設定放在 users/{uid}/settings/{name} */
export function createFirestoreSettingsRemote<T extends object>(db: Firestore, uid: string, name: string): SettingsRemote<T> {
  const ref = doc(db, 'users', uid, 'settings', name)
  return {
    watch: (onChange, onError) =>
      onSnapshot(ref, (snapshot) => onChange(snapshot.exists() ? snapshot.data() : undefined), onError),
    update: (update) =>
      runTransaction(db, async (transaction) => {
        const snapshot = await transaction.get(ref)
        const next = update(snapshot.exists() ? snapshot.data() : undefined)
        if (next) transaction.set(ref, next)
      }),
  }
}

/** 快捷鍵設定放在 users/{uid}/settings/shortcuts */
export function createFirestoreShortcutRemote(db: Firestore, uid: string): ShortcutRemote {
  const remote = createFirestoreSettingsRemote<ShortcutSettings>(db, uid, 'shortcuts')
  return { watchShortcutSettings: remote.watch, updateShortcutSettings: remote.update }
}

/** 色票放在 users/{uid}/settings/palette */
export function createFirestorePaletteRemote(db: Firestore, uid: string): SettingsRemote<Palette> {
  return createFirestoreSettingsRemote<Palette>(db, uid, 'palette')
}

/** 備註類型設定放在 users/{uid}/settings/noteTypes */
export function createFirestoreNoteTypesRemote(db: Firestore, uid: string): SettingsRemote<NoteTypeSettings> {
  return createFirestoreSettingsRemote<NoteTypeSettings>(db, uid, 'noteTypes')
}

/** 動畫設定放在 users/{uid}/settings/animation */
export function createFirestoreAnimationRemote(db: Firestore, uid: string): SettingsRemote<AnimationSettings> {
  return createFirestoreSettingsRemote<AnimationSettings>(db, uid, 'animation')
}

/** 動作列的排列放在 users/{uid}/settings/toolbar */
export function createFirestoreToolbarRemote(db: Firestore, uid: string): SettingsRemote<ToolbarLayouts> {
  return createFirestoreSettingsRemote<ToolbarLayouts>(db, uid, 'toolbar')
}
