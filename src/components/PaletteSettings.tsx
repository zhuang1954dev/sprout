import { useEffect, useState } from 'react'
import type { PaletteGroup } from '../core/palette'
import { isDefaultPalette } from '../core/palette'
import { ColorEditor } from './ColorEditor'
import { usePalette, usePaletteStore } from './paletteContext'
import { panelButton } from './ui'

const GROUPS: [PaletteGroup, string][] = [
  ['light', '淺色（背景色）'],
  ['dark', '深色（文字色、框線色、關聯線）'],
]

/** 設定視窗的「色票」頁籤：點色塊後用選色器替換，修改立即生效 */
export function PaletteSettings({ onClose }: { onClose: () => void }) {
  const store = usePaletteStore()
  const palette = usePalette()
  const [editing, setEditing] = useState<{ group: PaletteGroup; index: number } | null>(null)

  useEffect(() => {
    // 視窗開著時，按鍵不觸發畫布的快捷鍵
    const onKeyDown = (e: KeyboardEvent) => {
      e.stopImmediatePropagation()
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKeyDown, true)
    return () => window.removeEventListener('keydown', onKeyDown, true)
  }, [onClose])

  return (
    <>
      <div className="min-h-0 flex-1 overflow-y-auto px-3.5 pb-2">
        {GROUPS.map(([group, label]) => (
          <section key={group}>
            <h3 className="mt-3 mb-1.5 text-12 font-semibold text-subtle">{label}</h3>
            <div className="mb-2 flex gap-1.5">
              {palette[group].map((color, index) => {
                const active = editing?.group === group && editing.index === index
                return (
                  <button
                    key={index}
                    type="button"
                    title={color}
                    aria-label={`${label}第 ${index + 1} 色`}
                    aria-pressed={active}
                    className="aspect-square min-w-0 flex-1 cursor-pointer rounded-md border border-line p-0 aria-pressed:ring-2 aria-pressed:ring-accent aria-pressed:ring-offset-1"
                    style={{ background: color }}
                    onClick={() => setEditing(active ? null : { group, index })}
                  />
                )
              })}
            </div>
            {editing?.group === group && (
              <ColorEditor
                key={editing.index}
                value={palette[group][editing.index]}
                onChange={(color) => store.setColor(group, editing.index, color)}
              />
            )}
          </section>
        ))}
        <p className="mt-1 mb-0 text-12 text-muted">替換色票只影響之後的選擇，已經上色的節點不變。</p>
      </div>
      <div className="flex justify-between gap-1.5 border-t border-t-line-soft px-3.5 py-2.5">
        <button type="button" className={panelButton} disabled={isDefaultPalette(palette)} onClick={() => store.reset()}>
          恢復預設
        </button>
        <button
          type="button"
          className="cursor-pointer rounded-sm border border-accent bg-accent px-3.5 py-1 font-inherit text-13 text-white mobile:min-h-10"
          onClick={onClose}
        >
          完成
        </button>
      </div>
    </>
  )
}
