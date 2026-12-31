import { describe, expect, it } from 'vitest'
import { arrangeFiles, NO_FILTER, onlyCurrentFolder, revealFolders, type FileFilter, type FileSort, type ListedFile } from './fileList'
import type { Folder } from './model'

const folder = (id: string, createdAt: number, pinned = false): Folder => ({
  id,
  name: id,
  createdAt,
  updatedAt: createdAt,
  ...(pinned && { pinned: true }),
})
const file = (id: string, updatedAt: number, extra: Partial<ListedFile> = {}): ListedFile => ({
  id,
  title: id,
  updatedAt,
  ...extra,
})
const ids = (items: { id: string }[]) => items.map((item) => item.id)

describe('檔案列表排列', () => {
  it('資料夾與不放資料夾的檔案分開，各自依更新時間由新到舊', () => {
    const result = arrangeFiles(
      [file('a', 100, { folderId: 'f' }), file('b', 300, { folderId: 'f' }), file('c', 200), file('d', 400)],
      [folder('f', 50)],
    )
    expect(ids(result.folders.map((g) => g.folder))).toEqual(['f'])
    expect(ids(result.folders[0].files)).toEqual(['b', 'a'])
    expect(ids(result.files)).toEqual(['d', 'c'])
  })

  it('資料夾依其中最新檔案排序，空資料夾依建立時間', () => {
    const result = arrangeFiles([file('a', 100, { folderId: 'old' })], [folder('old', 10), folder('empty', 500)])
    expect(ids(result.folders.map((g) => g.folder))).toEqual(['empty', 'old'])
    expect(result.folders[1].updatedAt).toBe(100)
  })

  it('釘選的資料夾與檔案排在同一組最前面', () => {
    const result = arrangeFiles(
      [file('a', 100, { pinned: true }), file('b', 300), file('c', 50, { folderId: 'f2', pinned: true }), file('d', 60, { folderId: 'f2' })],
      [folder('f1', 900), folder('f2', 10, true)],
    )
    expect(ids(result.folders.map((g) => g.folder))).toEqual(['f2', 'f1'])
    expect(ids(result.folders[0].files)).toEqual(['c', 'd'])
    expect(ids(result.files)).toEqual(['a', 'b'])
  })

  it('所屬資料夾已不存在的檔案視為不放資料夾', () => {
    const result = arrangeFiles([file('a', 100, { folderId: 'gone' })], [])
    expect(ids(result.files)).toEqual(['a'])
  })
})

describe('檔案列表排序', () => {
  const files = [file('c', 100), file('A', 300), file('b10', 200), file('b9', 50, { pinned: true })]
  const folders = [folder('B', 10), folder('A', 900)]

  it('依名稱升冪／降冪（不分大小寫，數字依大小），釘選仍在前', () => {
    expect(ids(arrangeFiles(files, [], { key: 'name', order: 'asc' }).files)).toEqual(['b9', 'A', 'b10', 'c'])
    expect(ids(arrangeFiles(files, [], { key: 'name', order: 'desc' }).files)).toEqual(['b9', 'c', 'b10', 'A'])
  })

  it('名稱排序時英數字在中文之前', () => {
    const list = [file('筆記', 1), file('Alpha', 2), file('9 號', 3)]
    expect(ids(arrangeFiles(list, [], { key: 'name', order: 'asc' }).files)).toEqual(['9 號', 'Alpha', '筆記'])
  })

  it('依更新時間升冪／降冪，釘選仍在前', () => {
    expect(ids(arrangeFiles(files, [], { key: 'updatedAt', order: 'asc' }).files)).toEqual(['b9', 'c', 'b10', 'A'])
    expect(ids(arrangeFiles(files, [], { key: 'updatedAt', order: 'desc' }).files)).toEqual(['b9', 'A', 'b10', 'c'])
  })

  it('資料夾依名稱或更新時間排序', () => {
    const groups = (sort: FileSort) => arrangeFiles([], folders, sort).folders.map((g) => g.folder.id)
    expect(groups({ key: 'name', order: 'asc' })).toEqual(['A', 'B'])
    expect(groups({ key: 'updatedAt', order: 'asc' })).toEqual(['B', 'A'])
  })
})

describe('檔案列表篩選', () => {
  const now = new Date(2026, 11, 12, 15, 0).getTime()
  const at = (y: number, m: number, d: number, h = 12) => new Date(y, m - 1, d, h).getTime()
  const filter = (extra: Partial<FileFilter>): FileFilter => ({ ...NO_FILTER, ...extra })

  it('檔名關鍵字不分大小寫，包含即符合', () => {
    const list = [file('週會 Notes', 100), file('notes', 100), file('其他', 100)]
    expect(ids(arrangeFiles(list, [], undefined, filter({ keyword: 'NOTES' }), now).files).sort()).toEqual(['notes', '週會 Notes'])
  })

  it('固定區間：今天、最近 7 天、最近 30 天', () => {
    const today = file('今天', at(2026, 12, 12, 1))
    const week = file('五天前', at(2026, 12, 7))
    const month = file('二十天前', at(2026, 11, 22))
    const old = file('很久', at(2026, 1, 1))
    const list = [today, week, month, old]
    const shown = (range: FileFilter['range']) => ids(arrangeFiles(list, [], undefined, filter({ range }), now).files).sort()
    expect(shown('today')).toEqual(['今天'])
    expect(shown('7d')).toEqual(['五天前', '今天'].sort())
    expect(shown('30d')).toEqual(['二十天前', '五天前', '今天'].sort())
    expect(shown('all')).toHaveLength(4)
  })

  it('自訂起訖日期含當天，可只填一端', () => {
    const list = [file('a', at(2026, 12, 1, 0)), file('b', at(2026, 12, 5, 23)), file('c', at(2026, 12, 6, 0))]
    const shown = (from: string, to: string) =>
      ids(arrangeFiles(list, [], { key: 'name', order: 'asc' }, filter({ range: 'custom', from, to }), now).files)
    expect(shown('2026-12-01', '2026-12-05')).toEqual(['a', 'b'])
    expect(shown('2026-12-02', '')).toEqual(['b', 'c'])
    expect(shown('', '2026-12-01')).toEqual(['a'])
  })

  it('關鍵字與時間同時符合才顯示；沒有符合檔案的資料夾隱藏，資料夾名稱不參與比對', () => {
    const list = [
      file('會議', at(2026, 12, 10), { folderId: 'f' }),
      file('會議', at(2026, 1, 1), { folderId: 'g' }),
      file('筆記', at(2026, 12, 10)),
    ]
    const result = arrangeFiles(list, [folder('f', 1), { ...folder('g', 1), name: '會議資料夾' }], undefined, filter({ keyword: '會議', range: '7d' }), now)
    expect(result.folders.map((g) => g.folder.id)).toEqual(['f'])
    expect(result.files).toEqual([])
  })
})

describe('只顯示目前資料夾', () => {
  const folders = [folder('f', 1), folder('g', 1)]
  const list = [file('a', 1, { folderId: 'f' }), file('b', 1, { folderId: 'g' }), file('c', 1), file('d', 1, { folderId: 'gone' })]

  it('目前檔案在資料夾中：只留該資料夾與其中檔案', () => {
    const result = onlyCurrentFolder(list, folders, 'a')
    expect(ids(result.folders)).toEqual(['f'])
    expect(ids(result.files)).toEqual(['a'])
  })

  it('目前檔案不在資料夾（含資料夾已不存在）：只留不放資料夾的檔案', () => {
    for (const current of ['c', 'd']) {
      const result = onlyCurrentFolder(list, folders, current)
      expect(result.folders).toEqual([])
      expect(ids(result.files)).toEqual(['c', 'd'])
    }
  })
})

describe('revealFolders', () => {
  const folders = [folder('工作', 10, true), folder('新資料夾', 50), folder('舊資料', 5)]
  const files = [file('a', 100, { folderId: '舊資料' }), file('b', 90, { folderId: '新資料夾' })]
  const sort: FileSort = { key: 'updatedAt', order: 'desc' }

  it('不符合篩選的資料夾也顯示，依原本的順序', () => {
    const shown = arrangeFiles(files, folders, sort, { ...NO_FILTER, keyword: 'a' })
    expect(ids(shown.folders.map((group) => group.folder))).toEqual(['舊資料'])
    const revealed = revealFolders(shown, files, folders, sort, new Set(['新資料夾']))
    expect(ids(revealed.folders.map((group) => group.folder))).toEqual(['舊資料', '新資料夾'])
    expect(ids(revealed.folders[1].files)).toEqual(['b'])
  })

  it('已經顯示的資料夾維持篩選後的內容', () => {
    const shown = arrangeFiles(files, folders, sort)
    expect(revealFolders(shown, files, folders, sort, new Set(['新資料夾']))).toBe(shown)
  })
})
