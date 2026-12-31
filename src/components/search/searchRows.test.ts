import { describe, expect, it } from 'vitest'
import { addChild, createFile } from '../../core/operations'
import { linkRows, markedRow, searchRows } from './searchRows'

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

describe('linkRows', () => {
  it('目前畫布的節點之後列出其他畫布的節點，附上畫布與上層路徑', () => {
    const base = createFile('會議紀錄').canvases[0]
    const { canvas: other, nodeId } = addChild({ ...base, title: '會議紀錄' }, base.rootId)
    other.nodes[nodeId!].content = [{ type: 'text', text: '收合審查' }]
    const rows = linkRows(canvas, [canvas, other], { keyword: '收合', tagIds: [] }, sources.hits)
    expect(rows.map(({ group, label, detail, target }) => [group, label, detail, target])).toEqual([
      ['node', '收合規則', '', { canvasId: canvas.id, nodeId: canvas.rootId }],
      ['other', '收合審查', '會議紀錄', { canvasId: other.id, nodeId }],
    ])
  })

  it('名稱符合的畫布列在兩者之間，連到整張畫布', () => {
    const other = { ...createFile('十二月').canvases[0], title: '收合會議' }
    const rows = linkRows({ ...canvas, title: '收合規則' }, [{ ...canvas, title: '收合規則' }, other], { keyword: '收合', tagIds: [] }, sources.hits)
    expect(rows.map(({ group, label, detail, target }) => [group, label, detail, target])).toEqual([
      ['node', '收合規則', '', { canvasId: canvas.id, nodeId: canvas.rootId }],
      ['canvas', '收合規則', '目前的畫布', { canvasId: canvas.id }],
      ['canvas', '收合會議', undefined, { canvasId: other.id }],
    ])
  })

  it('勾選標籤時不列畫布', () => {
    const rows = linkRows(canvas, [{ ...canvas, title: '收合' }], { keyword: '收合', tagIds: ['t'] }, [])
    expect(rows).toEqual([])
  })
})

describe('markedRow', () => {
  const rows = searchRows({ ...sources, query: { keyword: '收合', tagIds: [] } })

  it('結果出現時標示第一個可以選的項目', () => {
    expect(markedRow(rows, null)?.id).toBe(`node:${canvas.rootId}`)
    expect(markedRow([{ ...rows[0], disabled: true }, ...rows.slice(1)], null)?.id).toBe('action:collapseAll')
  })

  it('移動後標示選到的項目', () => {
    expect(markedRow(rows, 'file:f')?.id).toBe('file:f')
  })
})
