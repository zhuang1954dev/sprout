import type { EditorStore } from '../store/editorStore'
import { commitEditing, saveEditing } from './editorBridge'
import { showToast } from './toast'

/** 左上角的畫布名與清單共用：換到其他畫布時結束編輯，其他操作保存內容後仍在編輯中 */
export function switchCanvas(store: EditorStore, canvasId: string) {
  if (canvasId === store.getState().canvasId) return
  commitEditing()
  store.switchCanvas(canvasId)
}

export function addCanvas(store: EditorStore) {
  commitEditing()
  store.addCanvas()
}

export function renameCanvas(store: EditorStore, canvasId: string, title: string) {
  saveEditing()
  store.renameCanvas(canvasId, title)
}

export function deleteCanvas(store: EditorStore, canvasId: string) {
  saveEditing()
  if (canvasId === store.getState().canvasId) commitEditing()
  store.deleteCanvas(canvasId)
}

/** 搬到…選擇目標：目標是自己或自己的分支時提示 */
export function moveToTarget(store: EditorStore, targetId: string) {
  if (!store.moveTo(targetId)) showToast('不能搬到自己的分支底下')
}
