import { describe, expect, it } from 'vitest'
import type { EditPanelDock } from './editPanelDock'
import { createEditPanelDockStorage } from './editPanelDock'

const KEY = 'sprout-edit-panel-dock'
const DEFAULT: EditPanelDock = { position: 'right', leftWidth: null, bottomHeight: null, floating: null }

function memoryStorage() {
  const map = new Map<string, string>()
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => void map.set(key, value),
  }
}

describe('editPanelDock', () => {
  it('沒有紀錄時固定在右側、使用預設大小', () => {
    expect(createEditPanelDockStorage(memoryStorage()).get()).toEqual(DEFAULT)
  })

  it('記住位置與各位置的大小，取整數', () => {
    const backing = memoryStorage()
    createEditPanelDockStorage(backing).set({
      position: 'floating',
      leftWidth: 400.4,
      bottomHeight: 300.6,
      floating: { x: 10.2, y: 20, width: 500, height: 480 },
    })
    expect(createEditPanelDockStorage(backing).get()).toEqual({
      position: 'floating',
      leftWidth: 400,
      bottomHeight: 301,
      floating: { x: 10, y: 20, width: 500, height: 480 },
    })
  })

  it('修改下方高度後，左側與浮動的大小不變', () => {
    const dock = createEditPanelDockStorage(memoryStorage())
    const floating = { x: 0, y: 0, width: 440, height: 480 }
    dock.set({ position: 'bottom', leftWidth: 400, bottomHeight: 320, floating })
    dock.set({ ...dock.get(), bottomHeight: 500 })
    expect(dock.get()).toEqual({ position: 'bottom', leftWidth: 400, bottomHeight: 500, floating })
  })

  it('紀錄無法解析時使用預設', () => {
    for (const text of ['{', 'null', '3', '"left"']) {
      const backing = memoryStorage()
      backing.setItem(KEY, text)
      expect(createEditPanelDockStorage(backing).get()).toEqual(DEFAULT)
    }
  })

  it('只有不正確的欄位使用預設', () => {
    const backing = memoryStorage()
    backing.setItem(KEY, JSON.stringify({ position: 'top', leftWidth: -5, bottomHeight: 300, floating: { x: 0, y: 0, width: 440 } }))
    expect(createEditPanelDockStorage(backing).get()).toEqual({ ...DEFAULT, bottomHeight: 300 })
  })

  it('瀏覽器不允許存取時使用預設，寫入不拋錯', () => {
    const fail = () => {
      throw new Error('denied')
    }
    const dock = createEditPanelDockStorage({ getItem: fail, setItem: fail })
    expect(dock.get()).toEqual(DEFAULT)
    expect(() => dock.set(DEFAULT)).not.toThrow()
  })
})
