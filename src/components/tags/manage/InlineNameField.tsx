import { useEffect, useRef, useState } from 'react'
import { useOverlay } from '../../page/overlays'

interface Props {
  label: string
  name?: string
  placeholder?: string
  maxLength: number
  /** 名稱不能使用的原因，顯示在下方 */
  errorOf: (name: string) => string | null
  /** name 為 null 時不修改；entered：按 Enter 完成 */
  onDone: (name: string | null, entered: boolean) => void
}

/** 在原位輸入名稱：Enter 或點其他地方完成，Esc 取消；名稱不能使用時，Enter 不會完成，點其他地方則取消 */
export function InlineNameField({ label, name = '', placeholder, maxLength, errorOf, onDone }: Props) {
  const input = useRef<HTMLInputElement>(null)
  const finished = useRef(false)
  const [value, setValue] = useState(name)
  const [touched, setTouched] = useState(false)
  const error = touched ? errorOf(value) : null

  const finish = (next: string | null, entered = false) => {
    // 移除輸入框時也會觸發 blur，只處理第一次
    if (finished.current) return
    finished.current = true
    const trimmed = next?.trim()
    onDone(trimmed && trimmed !== name ? trimmed : null, entered)
  }
  useOverlay({ close: () => finish(null) })

  useEffect(() => {
    input.current?.focus({ preventScroll: true })
    input.current?.select()
    input.current?.scrollIntoView({ block: 'nearest' })
  }, [])

  return (
    <div className="min-w-0 flex-1">
      <input
        ref={input}
        type="text"
        aria-label={label}
        aria-invalid={error !== null}
        value={value}
        placeholder={placeholder}
        maxLength={maxLength}
        autoComplete="off"
        enterKeyHint="done"
        className="box-border h-8 w-full rounded-lg border border-accent bg-white px-2 font-family-inherit text-14 text-ink outline-none placeholder:text-subtle aria-invalid:border-danger mobile:h-10 mobile:text-16"
        onChange={(e) => {
          setValue(e.target.value)
          setTouched(true)
        }}
        onBlur={() => finish(errorOf(value) ? null : value)}
        onKeyDown={(e) => {
          if (e.nativeEvent.isComposing || e.key !== 'Enter') return
          e.preventDefault()
          if (errorOf(value)) setTouched(true)
          else finish(value, true)
        }}
      />
      {error && (
        <p role="alert" className="m-0 pt-1.5 text-13 text-danger">
          {error}
        </p>
      )}
    </div>
  )
}
