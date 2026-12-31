import { describe, expect, it } from 'vitest'
import { createFile } from '../../core/operations'
import { searchRows } from './searchRows'

const canvas = createFile('收合規則').canvases[0]
const sources = {
  canvas,
  hits: [{ kind: 'node' as const, id: canvas.rootId }],
  actions: [
    { id: 'collapseAll', label: '全部收合', run: () => undefined },
    { id: 'delete', label: '刪除', reason: '先選取節點', run: () => undefined },
  ],
  files: [{ id: 'f', title: '收合測試', updatedAt: Date.now() }],
  onOpenFile: () => undefined,
}
const list = (keyword: string, tagIds: string[] = []) => searchRows({ ...sources, query: { keyword, tagIds } }).map((row) => row.id)

describe('searchRows', () => {
  it('依節點、動作、檔案排列，動作與檔案只比對名稱', () => {
    expect(list('收合')).toEqual([`node:${canvas.rootId}`, 'action:collapseAll', 'file:f'])
  })

  it('只勾選標籤時不列動作與檔案', () => {
    expect(list('', ['t'])).toEqual([`node:${canvas.rootId}`])
  })

  it('不能用的動作停用並寫出原因', () => {
    const row = searchRows({ ...sources, hits: [], query: { keyword: '刪除', tagIds: [] } })[0]
    expect(row).toMatchObject({ disabled: true, detail: '先選取節點' })
  })
})
