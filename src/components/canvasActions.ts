import type { Canvas } from '../core/model'
import type { EditorStore } from '../store/editorStore'
import { commitEditing, saveEditing } from './editorBridge'
import { showToast } from './toast'

/** 畫布分頁與手機面板共用：換到其他畫布時結束編輯，其他操作保存內容後仍在編輯中 */
export function switchCanvas(store: EditorStore, canvasId: string) {
  if (canvasId === store.getState().canvasId) return
  commitEditing()
  store.switchCanvas(canvasId)
}

export function addCanvas(store: EditorStore) {
  commitEditing()
  store.addCanvas()
}

export function renameCanvas(store: EditorStore, canvas: Canvas) {
  saveEditing()
  const title = window.prompt('畫布名稱', canvas.title)?.trim()
  if (title) store.renameCanvas(canvas.id, title)
}

export function deleteCanvas(store: EditorStore, canvas: Canvas) {
  saveEditing()
  if (!window.confirm(`刪除畫布「${canvas.title}」？可以按「上一步」救回。`)) return
  if (canvas.id === store.getState().canvasId) commitEditing()
  store.deleteCanvas(canvas.id)
}

/** 搬到…選擇目標：目標是自己或自己的分支時提示 */
export function moveToTarget(store: EditorStore, targetId: string) {
  if (!store.moveTo(targetId)) showToast('不能搬到自己的分支底下')
}
