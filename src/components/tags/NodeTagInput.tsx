import { useEffect, useRef } from 'react'
import type { SyntheticEvent } from 'react'
import { PLACEHOLDER } from './inputTag'
import { TagNameInput } from './TagNameInput'
import type { TagPicker } from './useTagPicker'

const stop = (e: SyntheticEvent) => e.stopPropagation()

/** 節點上的標籤輸入框（電腦） */
export function NodeTagInput({ picker }: { picker: TagPicker }) {
  const ref = useRef<HTMLInputElement>(null)
  const { full } = picker
  // 取得焦點時畫布不捲動；拿掉標籤後可以繼續輸入
  useEffect(() => {
    if (!full) ref.current?.focus({ preventScroll: true })
  }, [full])
  return (
    <TagNameInput
      ref={ref}
      value={picker.input}
      placeholder={PLACEHOLDER}
      disabled={full}
      aria-invalid={picker.error !== null}
      className="mind-controls absolute -inset-px box-border w-auto cursor-text rounded-full border border-accent bg-white px-1.5 py-0 font-family-inherit text-[length:inherit] leading-none text-ink outline-none placeholder:text-subtle disabled:cursor-default disabled:border-line disabled:bg-tile disabled:placeholder:text-faint enabled:aria-invalid:border-danger"
      onChange={picker.setInput}
      onSubmit={picker.submit}
      onClick={stop}
      onDoubleClick={stop}
      onPointerUp={stop}
    />
  )
}
