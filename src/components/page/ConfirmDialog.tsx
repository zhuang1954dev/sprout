import { useEffect, useRef } from 'react'
import { NO_SHORTCUTS, useOverlay } from './overlays'

interface Props {
  title: string
  message: string
  /** 「取消」之後的按鈕；危險的動作放在最後並以紅色標示 */
  actions: { label: string; danger?: boolean; run: () => void }[]
  onCancel: () => void
}

const button = 'flex h-9 cursor-pointer items-center justify-center rounded-lg border px-2.75 font-family-inherit text-14 mobile:min-h-11'
const plain = `${button} border-line bg-white text-ink hover:bg-hover`

/** 畫面中央的確認視窗；按「取消」、點視窗外或 Esc 不執行。手機的按鈕上下排列 */
export function ConfirmDialog({ title, message, actions, onCancel }: Props) {
  const dialog = useRef<HTMLDivElement>(null)
  useOverlay({ close: onCancel, shortcuts: NO_SHORTCUTS })
  useEffect(() => dialog.current?.focus(), [])

  return (
    <>
      <div className="fixed inset-0 z-20 bg-backdrop" onClick={onCancel} />
      <div
        ref={dialog}
        role="alertdialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        className="fixed top-1/2 left-1/2 z-21 box-border w-[min(--spacing(105),calc(100vw_-_--spacing(12)))] -translate-1/2 rounded-xl border border-line bg-white p-5 text-ink shadow-panel outline-none"
      >
        <div className="text-16 font-semibold break-words">{title}</div>
        <p className="mt-2 mb-4.5 text-14 text-subtle">{message}</p>
        <div className="flex justify-end gap-2 mobile:flex-col">
          <button type="button" className={plain} onClick={onCancel}>
            取消
          </button>
          {actions.map(({ label, danger, run }) => (
            <button
              key={label}
              type="button"
              className={danger ? `${button} border-danger bg-danger font-semibold text-white hover:brightness-95` : plain}
              onClick={run}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
    </>
  )
}
