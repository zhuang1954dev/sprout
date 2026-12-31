import type { ReactNode } from 'react'

/** 固定在畫面邊緣的一組按鈕 */
export function Bar({ label, className = '', children }: { label: string; className?: string; children: ReactNode }) {
  return (
    <div
      role="toolbar"
      aria-label={label}
      data-bar
      className={`pointer-events-auto box-border flex min-w-0 items-center gap-0.5 rounded-xl border border-line bg-white p-1 text-14 text-ink shadow-panel ${className}`}
    >
      {children}
    </div>
  )
}

export function BarDivider() {
  return <span className="mx-1 h-5.5 w-px flex-none bg-line" />
}
