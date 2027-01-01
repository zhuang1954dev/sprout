import { describe, expect, it } from 'vitest'
import { createFile, setEditLock } from './operations'
import { largestFreeArea, resolveEditLock } from './editLock'
import { mergeCanvas } from './mergeFile'
import { createStep } from './step'
import { isMindFile } from '../export/jsonFile'
import { createEditorStore, currentCanvas } from '../store/editorStore'

const file = createFile('檔案', 1)
const canvas = file.canvases[0]

describe('編輯時節點置中', () => {
  it('畫布沒設定時跟著全域，設定後以畫布為準', () => {
    expect(resolveEditLock(undefined, 'stay')).toBe('stay')
    expect(resolveEditLock('none', 'stay')).toBe('none')
  })

  it('改回跟著全域時移除欄位', () => {
    const locked = setEditLock(canvas, 'stay', 2)
    expect(locked.editLock).toBe('stay')
    expect('editLock' in setEditLock(locked, undefined, 3)).toBe(false)
    expect(setEditLock(canvas, undefined, 3)).toBe(canvas)
  })

  it('合併取有改過的那一邊，包含改回跟著全域', () => {
    const locked = setEditLock(canvas, 'return', 2)
    expect(mergeCanvas(canvas, canvas, locked).editLock).toBe('return')
    expect('editLock' in mergeCanvas(locked, locked, setEditLock(locked, undefined, 3))).toBe(false)
  })

  it('改動記入復原紀錄', () => {
    const next = { ...file, canvases: [setEditLock(canvas, 'stay', 2)] }
    expect(createStep(file, next, { canvasId: canvas.id, nodeId: null })).not.toBeNull()
  })

  it('JSON 保留畫布的設定，不認得的值不接受', () => {
    const exported = JSON.parse(JSON.stringify({ ...file, canvases: [setEditLock(canvas, 'stay', 2)] }))
    expect(isMindFile(exported)).toBe(true)
    expect(exported.canvases[0].editLock).toBe('stay')
    exported.canvases[0].editLock = 'always'
    expect(isMindFile(exported)).toBe(false)
  })

  it('置中範圍避開浮動面板', () => {
    const size = { width: 1000, height: 800 }
    expect(largestFreeArea(size, undefined)).toEqual({ x: 0, y: 0, width: 1000, height: 800 })
    expect(largestFreeArea(size, { x: 540, y: 74, width: 440, height: 480 })).toEqual({ x: 0, y: 0, width: 540, height: 800 })
  })
})

describe('store 的畫布鎖定', () => {
  it('可以復原與重做', () => {
    const store = createEditorStore(createFile('檔案', 1))
    store.setEditLock('stay')
    expect(currentCanvas(store.getState()).editLock).toBe('stay')
    store.undo()
    expect('editLock' in currentCanvas(store.getState())).toBe(false)
    store.redo()
    expect(currentCanvas(store.getState()).editLock).toBe('stay')
  })
})
