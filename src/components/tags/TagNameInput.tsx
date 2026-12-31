import type { ComponentProps } from 'react'
import { MAX_TAG_NAME_LENGTH } from '../../core/tags'

interface Props extends Omit<ComponentProps<'input'>, 'value' | 'onChange' | 'onSubmit'> {
  value: string
  onChange: (value: string) => void
  onSubmit: () => void
  /** 不能再輸入；仍留住焦點，按鍵才不會改由畫布接收而動到節點 */
  full?: boolean
}

/** 輸入標籤名稱：按 Enter 完成；輸入法選字中的 Enter 不算 */
export function TagNameInput({ onChange, onSubmit, full, ...props }: Props) {
  return (
    <input
      type="text"
      data-tag-input
      aria-label="標籤名稱"
      maxLength={MAX_TAG_NAME_LENGTH}
      autoCapitalize="off"
      autoComplete="off"
      autoCorrect="off"
      spellCheck={false}
      enterKeyHint="done"
      readOnly={full}
      aria-disabled={full}
      {...props}
      onChange={(e) => onChange(e.target.value)}
      onKeyDown={(e) => {
        if (e.key !== 'Enter' || e.nativeEvent.isComposing) return
        e.preventDefault()
        onSubmit()
      }}
    />
  )
}
