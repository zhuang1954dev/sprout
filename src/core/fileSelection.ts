/** 「所有檔案」的勾選：一個以上的檔案，或一個資料夾 */
export type FileSelection = { kind: 'files'; ids: readonly string[] } | { kind: 'folder'; id: string }

/** 勾選或取消勾選檔案；原本勾選的是資料夾時改為只選這個檔案。都沒有勾選時為 null */
export function toggleFile(selection: FileSelection | null, id: string): FileSelection | null {
  const ids = selection?.kind === 'files' ? selection.ids : []
  const next = ids.includes(id) ? ids.filter((item) => item !== id) : [...ids, id]
  return next.length > 0 ? { kind: 'files', ids: next } : null
}

/** 勾選資料夾時取消其他勾選；再按一次取消 */
export function toggleFolder(selection: FileSelection | null, id: string): FileSelection | null {
  return selection?.kind === 'folder' && selection.id === id ? null : { kind: 'folder', id }
}

/** 去掉已經不存在的檔案或資料夾（例如在其他裝置刪除） */
export function keepExisting(
  selection: FileSelection | null,
  files: readonly { id: string }[],
  folders: readonly { id: string }[],
): FileSelection | null {
  if (selection === null) return null
  if (selection.kind === 'folder') return folders.some(({ id }) => id === selection.id) ? selection : null
  const ids = selection.ids.filter((id) => files.some((file) => file.id === id))
  return ids.length > 0 ? { kind: 'files', ids } : null
}
