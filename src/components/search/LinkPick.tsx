import type { HitDescription } from '../../core/search'
import { Icon } from '../Icon'

/** 「連結節點」時輸入框上方的內容 */
export interface LinkPickControls {
  /** 游標在連到節點或畫布的連結裡時，目前連到的項目 */
  current: HitDescription | null
  text: string
  /** 顯示文字留空時使用的節點或畫布名稱 */
  defaultText: string
  onTextChange: (text: string) => void
  /** 沒有可以連結的項目時省略 */
  onSubmit?: () => void
  onRemove: () => void
}

/** 清單最上面：目前連到哪裡，以及移除連結 */
export function LinkCurrent({ current, onRemove }: { current: HitDescription; onRemove: () => void }) {
  return (
    <div className="flex flex-none items-center gap-3 bg-tile px-3 py-1.5 text-13 text-ink">
      <span className="flex-none text-subtle">目前連到</span>
      <span className="min-w-0 truncate">{current.label}</span>
      <span className="min-w-0 flex-1 truncate text-subtle">{current.detail}</span>
      <button
        type="button"
        className="flex min-h-7 flex-none cursor-pointer items-center gap-1.25 border-none bg-transparent p-0 font-family-inherit text-13 text-danger hover:underline mobile:min-h-11"
        onClick={onRemove}
      >
        <Icon name="delete" size={16} />
        移除連結
      </button>
    </div>
  )
}

/** 清單最下面：顯示文字，以及加入或更新 */
export function LinkForm({ current, text, defaultText, onTextChange, onSubmit }: LinkPickControls) {
  return (
    <form
      className="flex flex-none items-center gap-1.5 border-t border-t-line bg-tile p-2"
      onSubmit={(e) => {
        e.preventDefault()
        onSubmit?.()
      }}
    >
      <label className="flex min-w-0 flex-1 items-center gap-2 text-13 text-subtle">
        <span className="flex-none">顯示文字</span>
        <input
          type="text"
          autoComplete="off"
          enterKeyHint="done"
          className="box-border h-8.5 min-w-0 flex-1 rounded-lg border border-line bg-white px-2.5 font-family-inherit text-14 text-ink outline-none placeholder:text-subtle focus:border-accent mobile:h-10.5 mobile:text-16"
          value={text}
          placeholder={defaultText}
          onChange={(e) => onTextChange(e.target.value)}
        />
      </label>
      <button
        type="submit"
        disabled={!onSubmit}
        className="h-8.5 flex-none cursor-pointer rounded-lg border-none bg-accent px-2.75 font-family-inherit text-14 text-white disabled:cursor-default disabled:bg-hover disabled:text-faint mobile:h-10.5"
      >
        {current ? '更新' : '加入'}
      </button>
    </form>
  )
}
