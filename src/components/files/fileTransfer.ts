import { createId } from '../../core/id'
import type { Folder, MindFile } from '../../core/model'
import { fileWithinLimit, NODE_LIMIT_TEXT } from '../../core/nodeLimit'
import { downloadBlob } from '../../export/download'
import { exportFileName } from '../../export/fileName'
import { buildFileMarkdownEntries, buildFolderMarkdownEntries, buildFolderZipEntries, parseFolderZip } from '../../export/folderZip'
import type { ExportedFile } from '../../export/jsonFile'
import { buildExport, dataUrlToBlob, parseExport, prepareImport } from '../../export/jsonFile'
import type { ZipEntry } from '../../export/zip'
import { createZip, readZip } from '../../export/zip'
import type { FileSession } from '../../store/fileSession'
import type { FolderSession } from '../../store/folderSession'

const downloadZip = (title: string, entries: ZipEntry[]) =>
  downloadBlob(exportFileName(title, 'zip'), new Blob([createZip(entries)], { type: 'application/zip' }))

async function readFile(session: FileSession, id: string): Promise<MindFile> {
  const file = await session.read(id)
  if (!file) throw new Error('檔案不存在')
  return file
}

/** 下載單檔 JSON；不切換目前開啟的檔案 */
export async function exportFileJson(session: FileSession, id: string): Promise<void> {
  const file = await readFile(session, id)
  const data = await buildExport(file, session.loadImage)
  downloadBlob(exportFileName(file.title, 'json'), new Blob([JSON.stringify(data)], { type: 'application/json' }))
}

/** 下載單檔 Markdown zip；不切換目前開啟的檔案 */
export async function exportFileMarkdown(session: FileSession, id: string): Promise<void> {
  const file = await readFile(session, id)
  downloadZip(file.title, await buildFileMarkdownEntries(file, session.loadImage))
}

async function readFolderFiles(session: FileSession, folder: Folder): Promise<MindFile[]> {
  await session.flush()
  const files: MindFile[] = []
  for (const { id, folderId } of await session.list()) {
    const file = folderId === folder.id ? await session.read(id) : undefined
    if (file) files.push(file)
  }
  return files
}

/** 下載可以再匯入的資料夾 zip：每個檔案一個 JSON */
export async function exportFolderZip(session: FileSession, folder: Folder): Promise<void> {
  downloadZip(folder.name, await buildFolderZipEntries(folder, await readFolderFiles(session, folder), session.loadImage))
}

/** 下載資料夾 Markdown zip：每個檔案一個子資料夾 */
export async function exportFolderMarkdown(session: FileSession, folder: Folder): Promise<void> {
  downloadZip(folder.name, await buildFolderMarkdownEntries(await readFolderFiles(session, folder), session.loadImage))
}

/** 匯入的結果：開啟的檔案、建立的資料夾，或無法匯入的原因 */
export type ImportResult = { kind: 'file' } | { kind: 'folder'; folder: Folder } | { kind: 'rejected'; message: string }

const REJECTED = {
  format: { kind: 'rejected', message: '無法匯入：檔案格式不正確' },
  limit: { kind: 'rejected', message: `無法匯入：${NODE_LIMIT_TEXT}` },
} as const

/** 匯入 JSON（建立新檔案並開啟）或資料夾 zip（建立新資料夾，不開啟檔案）；noteTypeIds 為保留的備註類型 */
export async function importPicked(
  picked: File,
  { session, folders, noteTypeIds }: { session: FileSession; folders: FolderSession; noteTypeIds: ReadonlySet<string> },
): Promise<ImportResult> {
  const prepare = (data: ExportedFile) => {
    const { file, assets } = prepareImport(data, createId, Date.now(), noteTypeIds)
    return { file, assets: assets.map(({ id, dataUrl }) => ({ id, blob: dataUrlToBlob(dataUrl) })) }
  }

  if (/\.zip$/i.test(picked.name) || picked.type === 'application/zip') {
    const entries = await readZip(new Uint8Array(await picked.arrayBuffer()))
    const parsed = entries ? parseFolderZip(entries) : ({ ok: false, reason: 'format' } as const)
    if (!parsed.ok) return REJECTED[parsed.reason]
    const { name, color, files } = parsed.folder
    const folder = await folders.importFolder(
      name,
      color,
      files.map((data) => ({ ...prepare(data), pinned: data.file.pinned === true })),
    )
    return { kind: 'folder', folder }
  }

  const data = parseExport(await picked.text())
  if (!data) return REJECTED.format
  if (!fileWithinLimit(data.file)) return REJECTED.limit
  const { file, assets } = prepare(data)
  await session.importFile(file, assets)
  return { kind: 'file' }
}
