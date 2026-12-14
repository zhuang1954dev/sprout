import { useEffect, useRef } from 'react'
import type { KeyboardEvent } from 'react'
import type { Point } from '../core/model'
import { applyTextEdits, autoNumberNewLine } from '../core/autoNumber'
import { comboFromEvent, matchAction } from '../core/shortcuts'
import { useAnimationStore } from './animationContext'
import { useShortcutStore } from './shortcutKeys'

interface Props {
  label: string
  /** 標籤中心（畫布座標） */
  at: Point
  /** 結束編輯並送出內容（內容沒變時由 store 略過，不算一步） */
  onFinish: (label: string) => void
}

/** 關聯線標籤的編輯框：純文字，可換行；按鍵依快捷鍵設定的「編輯中」情境 */
export function RelationLabelEditor({ label, at, onFinish }: Props) {
  const shortcuts = useShortcutStore()
  const animation = useAnimationStore()
  const ref = useRef<HTMLTextAreaElement>(null)
  const finishedRef = useRef(false)

  const resize = () => {
    const el = ref.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${el.scrollHeight}px`
  }

  useEffect(() => {
    const el = ref.current
    if (!el) return
    el.focus()
    el.select()
    resize()
  }, [])

  const finish = () => {
    if (finishedRef.current) return
    finishedRef.current = true
    onFinish(ref.current?.value ?? label)
  }

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.nativeEvent.isComposing) return
    if (e.key === 'Escape') {
      e.preventDefault()
      finish()
      return
    }
    const action = matchAction(shortcuts.getState(), 'editing', comboFromEvent(e.nativeEvent))
    // 沒有指定動作的 Enter、Tab 也不交給瀏覽器（避免換行或移走焦點）
    if (action || e.key === 'Enter' || e.key === 'Tab') e.preventDefault()
    if (action === 'finishEditing') finish()
    else if (action === 'newLine') {
      const el = e.currentTarget
      const result = animation.getState().autoNumber.relationLabel
        ? autoNumberNewLine(el.value, el.selectionStart, el.selectionEnd)
        : null
      if (result) {
        el.value = applyTextEdits(el.value, result.edits)
        el.setSelectionRange(result.caret, result.caret)
      } else el.setRangeText('\n', el.selectionStart, el.selectionEnd, 'end')
      resize()
    }
  }

  return (
    <textarea
      ref={ref}
      aria-label="關聯線標籤"
      className="mind-editor absolute z-2 box-border w-40 -translate-1/2 resize-none overflow-hidden rounded-md border border-accent bg-white px-1.5 py-0.5 text-center font-inherit text-13 leading-5 text-ink outline-none"
      style={{ left: at.x, top: at.y }}
      rows={1}
      defaultValue={label}
      onInput={resize}
      onKeyDown={onKeyDown}
      onBlur={finish}
    />
  )
}
