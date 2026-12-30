import { useSyncExternalStore } from 'react'
import type { Toaster } from './toast'
import { toaster as defaultToaster } from './toast'

/** 顯示提示訊息：放在工具列旁，桌面在工具列下方、手機在工具列上方；點一下關閉。className 為定位方式 */
export function ToastHost({ toaster = defaultToaster, className = 'relative' }: { toaster?: Toaster; className?: string }) {
  const items = useSyncExternalStore(toaster.subscribe, toaster.getItems)
  return (
    <div className={`z-30 h-0 ${className}`}>
      <div
        className="pointer-events-none absolute inset-x-0 top-2 flex flex-col items-center gap-2 px-3 mobile:top-auto mobile:bottom-2 mobile:flex-col-reverse"
        role="status" aria-live="polite">
        {items.map((item) => (
          <button key={item.id} type="button" className="pointer-events-auto max-w-[min(--spacing(120),100%)] cursor-pointer rounded-lg border-none bg-ink-soft px-4 py-2.5 text-center font-inherit text-14 text-white shadow-toast mobile:min-h-11 mobile:text-15"
            onClick={() => toaster.dismiss(item.id)}>
            {item.message}
          </button>
        ))}
      </div>
    </div>
  )
}
