import { ActionButton } from '../page/ActionButton'

interface Props {
  text: string
  onCancel: () => void
  /** 「完成」（統一寬度才有）；disabled 時停用 */
  finish?: { run: () => void; disabled: boolean }
}

/** 點選節點中：下方輸入框的位置換成提示與「取消」 */
export function PickPrompt({ text, onCancel, finish }: Props) {
  return (
    <div
      role="status"
      className="box-border flex items-center gap-0.5 rounded-xl border border-line bg-white p-1 text-14 text-ink shadow-panel mobile:h-13"
      onMouseDown={(e) => e.preventDefault()}
    >
      <span className="min-w-0 flex-1 truncate pl-3">{text}</span>
      <ActionButton label="取消" onClick={onCancel} />
      {finish && <ActionButton label="完成" primary disabled={finish.disabled} onClick={finish.run} />}
    </div>
  )
}
