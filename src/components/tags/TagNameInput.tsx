import type { ComponentProps } from 'react'
import { MAX_TAG_NAME_LENGTH } from '../../core/tags'

interface Props extends Omit<ComponentProps<'input'>, 'value' | 'onChange' | 'onSubmit'> {
  value: string
  onChange: (value: string) => void
  onSubmit: () => void
}

/** 輸入標籤名稱：按 Enter 完成；輸入法選字中的 Enter 不算 */
export function TagNameInput({ onChange, onSubmit, ...props }: Props) {
  return (
    <input
      type="text"
      aria-label="標籤名稱"
      maxLength={MAX_TAG_NAME_LENGTH}
      autoCapitalize="off"
      autoComplete="off"
      autoCorrect="off"
      spellCheck={false}
      enterKeyHint="done"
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
