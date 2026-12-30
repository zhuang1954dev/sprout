import { useState } from 'react'
import type { PaletteGroup } from '../../core/palette'
import { isDefaultPalette } from '../../core/palette'
import { ColorEditor } from '../ColorEditor'
import { usePalette, usePaletteStore } from '../paletteContext'
import { settingButton, SettingsCard } from './fields'

const GROUPS: [PaletteGroup, string][] = [
  ['light', '淺色（背景色）'],
  ['dark', '深色（文字色、框線色、關聯線）'],
]

/** 設定頁的「色票」段：點色塊後用選色器替換，修改立即生效 */
export function PaletteSettings() {
  const store = usePaletteStore()
  const palette = usePalette()
  const [editing, setEditing] = useState<{ group: PaletteGroup; index: number } | null>(null)

  return (
    <>
      <SettingsCard heading="色票">
        {GROUPS.map(([group, label]) => (
          <div key={group} className="border-t border-t-line px-4 py-3 first:border-t-0">
            <h3 className="mt-0 mb-2 text-13 font-normal">{label}</h3>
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
          </div>
        ))}
      </SettingsCard>
      <div className="flex items-center gap-3 pt-2.5">
        <p className="m-0 min-w-0 flex-1 text-13 text-subtle">替換色票只影響之後的選擇，已經上色的節點不變。</p>
        <button type="button" className={settingButton} disabled={isDefaultPalette(palette)} onClick={() => store.reset()}>
          恢復預設
        </button>
      </div>
    </>
  )
}
