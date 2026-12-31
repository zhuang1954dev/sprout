import { useEffect, useRef, useState } from 'react'
import { Icon } from '../Icon'

/** 檔案太大、無法同步的警告：電腦滑鼠移到圖示上、手機點一下圖示時列出檔名與原因 */
export function SyncWarning({ titles }: { titles: readonly string[] }) {
  const box = useRef<HTMLDivElement>(null)
  const [shown, setShown] = useState(false)

  useEffect(() => {
    if (!shown) return
    const onPointerDown = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) setShown(false)
    }
    window.addEventListener('pointerdown', onPointerDown, true)
    return () => window.removeEventListener('pointerdown', onPointerDown, true)
  }, [shown])

  const text = `${titles.map((title) => `「${title}」`).join('、')}檔案太大，無法同步，資料保留在本機。`
  return (
    <div
      ref={box}
      className="pointer-events-auto absolute top-13.5 left-0 size-11.5 mobile:top-15.5"
      onPointerEnter={(e) => e.pointerType === 'mouse' && setShown(true)}
      onPointerLeave={(e) => e.pointerType === 'mouse' && setShown(false)}
    >
      <button
        type="button"
        aria-label={text}
        className="flex size-full cursor-pointer items-center justify-center border-none bg-transparent p-0 text-warn"
        onPointerUp={(e) => e.pointerType !== 'mouse' && setShown(!shown)}
        onKeyDown={(e) => {
          if (e.key !== 'Enter') return
          e.preventDefault()
          setShown(!shown)
        }}
      >
        <Icon name="warning" size={22} />
      </button>
      {shown && (
        <div
          role="tooltip"
          className="absolute top-13.5 left-0 z-28 box-border w-max max-w-[min(--spacing(120),calc(100vw_-_--spacing(6)))] rounded-lg bg-ink px-3 py-2 text-13 leading-normal text-white shadow-panel before:absolute before:-top-1 before:left-4.5 before:size-2.5 before:rotate-45 before:bg-ink before:content-['']"
        >
          <span className="relative">{text}</span>
        </div>
      )}
    </div>
  )
}
