import { isColor } from '../core/color'
import type { Folder, MindFile } from '../core/model'
import { fileWithinLimit } from '../core/nodeLimit'
import { exportFileName } from './fileName'
import type { ExportedFile } from './jsonFile'
import { buildExport, imageAssetIds, parseExport } from './jsonFile'
import { imageExtension, toMarkdownExport } from './markdownCanvases'
import type { ZipEntry } from './zip'

export const FOLDER_FORMAT = 'sprout-folder'
export const FOLDER_VERSION = 1
const MANIFEST = 'folder.json'

interface FolderManifest {
  format: typeof FOLDER_FORMAT
  version: typeof FOLDER_VERSION
  name: string
  color?: string
}

/** 資料夾 zip 的內容：資料夾名稱、顏色與其中每個檔案（同單檔 JSON 匯出格式） */
export interface FolderExport {
  name: string
  color?: string
  files: ExportedFile[]
}

/** 每個檔案一個「檔名.json」（同名時加編號），加上記錄資料夾名稱與顏色的 folder.json */
export async function buildFolderZipEntries(
  folder: Folder,
  files: MindFile[],
  load: (assetId: string) => Promise<Blob | undefined>,
  now: number = Date.now(),
): Promise<ZipEntry[]> {
  const encoder = new TextEncoder()
  const manifest: FolderManifest = { format: FOLDER_FORMAT, version: FOLDER_VERSION, name: folder.name }
  if (folder.color !== undefined) manifest.color = folder.color
  const entries: ZipEntry[] = [{ name: MANIFEST, data: encoder.encode(JSON.stringify(manifest)) }]
  const used = new Set([MANIFEST])
  for (const file of files) {
    const base = exportFileName(file.title, 'json').slice(0, -'.json'.length)
    let name = `${base}.json`
    for (let n = 2; used.has(name); n++) name = `${base} ${n}.json`
    used.add(name)
    entries.push({ name, data: encoder.encode(JSON.stringify(await buildExport(file, load, now))) })
  }
  return entries
}

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

export type FolderZipResult = { ok: true; folder: FolderExport } | { ok: false; reason: 'format' | 'limit' }

/**
 * 解析資料夾 zip：folder.json 所在的資料夾為根（解壓縮後重新壓縮多一層資料夾也可以），
 * 同一層的 .json 都必須是本工具匯出的檔案；任一不符整包不匯入
 */
export function parseFolderZip(entries: ZipEntry[]): FolderZipResult {
  const decoder = new TextDecoder()
  const manifests = entries.filter((entry) => entry.name === MANIFEST || entry.name.endsWith(`/${MANIFEST}`))
  if (manifests.length !== 1) return { ok: false, reason: 'format' }
  const root = manifests[0].name.slice(0, -MANIFEST.length)
  let manifest: unknown
  try {
    manifest = JSON.parse(decoder.decode(manifests[0].data))
  } catch {
    return { ok: false, reason: 'format' }
  }
  if (!isObject(manifest) || manifest.format !== FOLDER_FORMAT || manifest.version !== FOLDER_VERSION) return { ok: false, reason: 'format' }
  if (typeof manifest.name !== 'string') return { ok: false, reason: 'format' }
  const files: ExportedFile[] = []
  for (const entry of entries) {
    if (entry === manifests[0] || !entry.name.startsWith(root)) continue
    const rest = entry.name.slice(root.length)
    if (rest.includes('/') || !rest.toLowerCase().endsWith('.json')) continue
    const data = parseExport(decoder.decode(entry.data))
    if (!data) return { ok: false, reason: 'format' }
    if (!fileWithinLimit(data.file)) return { ok: false, reason: 'limit' }
    files.push(data)
  }
  const folder: FolderExport = { name: manifest.name, files }
  if (isColor(manifest.color)) folder.color = manifest.color
  return { ok: true, folder }
}

type LoadImage = (assetId: string) => Promise<Blob | undefined>

/** 單檔 Markdown zip：每個畫布一個 .md，加上共用的 images/ */
export async function buildFileMarkdownEntries(file: MindFile, load: LoadImage): Promise<ZipEntry[]> {
  const encoder = new TextEncoder()
  const blobs = new Map<string, Blob>()
  for (const id of imageAssetIds(file)) {
    const blob = await load(id)
    if (blob) blobs.set(id, blob)
  }
  const { docs, images } = toMarkdownExport(file, (id) => imageExtension(blobs.get(id)?.type ?? ''))
  const entries: ZipEntry[] = docs.map((doc) => ({ name: doc.fileName, data: encoder.encode(doc.text) }))
  for (const image of images) {
    const blob = blobs.get(image.assetId)
    if (blob) entries.push({ name: image.path, data: new Uint8Array(await blob.arrayBuffer()) })
  }
  return entries
}

/** 資料夾 Markdown zip：每個檔案一個子資料夾「檔名/」（同名時加編號），內容同單檔的 Markdown zip */
export async function buildFolderMarkdownEntries(files: MindFile[], load: LoadImage): Promise<ZipEntry[]> {
  const entries: ZipEntry[] = []
  const used = new Set<string>()
  for (const file of files) {
    const base = exportFileName(file.title, 'md').slice(0, -'.md'.length)
    let dir = base
    for (let n = 2; used.has(dir); n++) dir = `${base} ${n}`
    used.add(dir)
    for (const entry of await buildFileMarkdownEntries(file, load)) entries.push({ ...entry, name: `${dir}/${entry.name}` })
  }
  return entries
}
