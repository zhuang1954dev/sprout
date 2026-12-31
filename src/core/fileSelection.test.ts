import { describe, expect, it } from 'vitest'
import { keepExisting, toggleFile, toggleFolder } from './fileSelection'

describe('fileSelection', () => {
  it('檔案可以勾選多個，全部取消後沒有勾選', () => {
    const one = toggleFile(null, 'a')
    const two = toggleFile(one, 'b')
    expect(two).toEqual({ kind: 'files', ids: ['a', 'b'] })
    expect(toggleFile(two, 'a')).toEqual({ kind: 'files', ids: ['b'] })
    expect(toggleFile(one, 'a')).toBeNull()
  })

  it('勾選資料夾時取消其他勾選，勾選檔案時取消資料夾', () => {
    const files = toggleFile(toggleFile(null, 'a'), 'b')
    const folder = toggleFolder(files, 'f')
    expect(folder).toEqual({ kind: 'folder', id: 'f' })
    expect(toggleFolder(folder, 'g')).toEqual({ kind: 'folder', id: 'g' })
    expect(toggleFolder(folder, 'f')).toBeNull()
    expect(toggleFile(folder, 'a')).toEqual({ kind: 'files', ids: ['a'] })
  })

  it('去掉已經不存在的項目', () => {
    expect(keepExisting({ kind: 'files', ids: ['a', 'b'] }, [{ id: 'b' }], [])).toEqual({ kind: 'files', ids: ['b'] })
    expect(keepExisting({ kind: 'files', ids: ['a'] }, [{ id: 'b' }], [])).toBeNull()
    expect(keepExisting({ kind: 'folder', id: 'f' }, [], [{ id: 'f' }])).toEqual({ kind: 'folder', id: 'f' })
    expect(keepExisting({ kind: 'folder', id: 'f' }, [{ id: 'f' }], [])).toBeNull()
    expect(keepExisting(null, [], [])).toBeNull()
  })
})
