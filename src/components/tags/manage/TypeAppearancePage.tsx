import { useRef, useState } from 'react'
import type { ReactNode } from 'react'
import type { MindFile, TagType } from '../../../core/model'
import type { ShortcutAction } from '../../../core/shortcuts'
import { DEFAULT_TAG_COLOR, sortedTags } from '../../../core/tags'
import { defaultTagTypeId, typeOfTag } from '../../../core/tagTypes'
import type { EditorStore } from '../../../store/editorStore'
import { tagChipStyle } from '../../nodeAppearance'
import { ActionButton } from '../../page/ActionButton'
import { ConfirmDialog } from '../../page/ConfirmDialog'
import { FullPage } from '../../page/FullPage'
import { Popover } from '../../page/Popover'
import { PopoverItem } from '../../page/PopoverItem'
import { PLACEMENT_SLOTS, SAMPLE_NODE, sampleTagPosition } from './placementStage'
import { TypeStyleFields } from './TypeStyleFields'

interface Props {
  store: EditorStore
  file: MindFile
  type: TagType
  shortcuts: readonly ShortcutAction[]
  /** 標題列的上一步、下一步 */
  history: ReactNode
  onBack: () => void
}

/** 「類型的外觀」整頁：在範例節點上點選位置，並設定樣式、預設類型與刪除 */
export function TypeAppearancePage({ store, file, type, shortcuts, history, onBack }: Props) {
  const more = useRef<HTMLButtonElement>(null)
  const [moreOpen, setMoreOpen] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const isDefault = type.id === defaultTagTypeId(file)
  const sample = sortedTags(file).find((tag) => typeOfTag(file, tag).id === type.id) ?? { name: '標籤', color: DEFAULT_TAG_COLOR }
  const { style } = type

  const setDefault = { label: '設為預設類型', disabled: isDefault, run: () => store.setDefaultTagType(type.id) }
  const remove = { label: '刪除類型', disabled: isDefault, run: () => setDeleting(true) }

  return (
    <FullPage
      title={`${type.name}的外觀`}
      onBack={onBack}
      shortcuts={shortcuts}
      actions={
        <>
          {history}
          <div className="flex gap-1 mobile:hidden">
            <ActionButton label={setDefault.label} disabled={setDefault.disabled} onClick={setDefault.run} />
            <ActionButton icon="delete" label={remove.label} disabled={remove.disabled} onClick={remove.run} />
          </div>
          <div className="hidden mobile:block">
            <ActionButton ref={more} icon="more" label="更多" layout="icon" expanded={moreOpen} onClick={() => setMoreOpen(true)} />
          </div>
        </>
      }
    >
      <div className="flex min-h-0 flex-1 flex-wrap content-start items-start gap-7 overflow-y-auto px-10 py-8.5 mobile:flex-col mobile:flex-nowrap mobile:gap-0 mobile:p-0">
        <div className="relative h-105 min-w-93 flex-[0_1_--spacing(155)] overflow-hidden rounded-xl bg-sidebar mobile:m-3 mobile:h-64 mobile:w-[calc(100%_-_--spacing(6))] mobile:min-w-0 mobile:flex-none">
          <div
            className="absolute top-1/2 left-1/2 box-border flex -translate-1/2 items-center justify-center rounded-xl border border-faint bg-white text-16"
            style={SAMPLE_NODE}
          >
            需求
          </div>
          <div role="radiogroup" aria-label="位置">
            {PLACEMENT_SLOTS.map(({ placement, label, x, y }) => {
              const active = placement === style.placement
              return (
                <button
                  key={placement}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  aria-label={label}
                  title={label}
                  className={`absolute box-border h-4.5 w-11.5 -translate-1/2 cursor-pointer rounded-full border border-dashed border-faint bg-white p-0 hover:border-accent hover:bg-accent-soft ${active ? 'invisible' : ''}`}
                  style={{ left: `calc(50% + ${x}px)`, top: `calc(50% + ${y}px)` }}
                  onClick={() => store.setTagTypeStyle(type.id, { placement })}
                />
              )
            })}
          </div>
          <span
            data-sample-tag={style.placement}
            className="pointer-events-none absolute"
            style={{ ...tagChipStyle(sample.color, style, 'rounded'), ...sampleTagPosition(style.placement, style.align) }}
          >
            {sample.name}
          </span>
        </div>
        <div className="box-border w-107.5 flex-none rounded-xl border border-line bg-white px-3.5 py-2.5 mobile:w-full mobile:flex-1 mobile:rounded-none mobile:border-x-0 mobile:border-b-0">
          <TypeStyleFields style={style} onChange={(patch) => store.setTagTypeStyle(type.id, patch)} />
        </div>
      </div>
      {moreOpen && (
        <Popover label="類型的操作" anchor={more} placement="below" onClose={() => setMoreOpen(false)} sheetTitle={type.name} list>
          {[setDefault, remove].map(({ label, disabled, run }) => (
            <PopoverItem
              key={label}
              label={label}
              disabled={disabled}
              onClick={() => {
                setMoreOpen(false)
                run()
              }}
            />
          ))}
        </Popover>
      )}
      {deleting && (
        <ConfirmDialog
          title={`刪除類型「${type.name}」？`}
          message="屬於它的標籤會改成預設類型。"
          actions={[
            {
              label: '刪除',
              danger: true,
              run: () => {
                onBack()
                store.deleteTagType(type.id)
              },
            },
          ]}
          onCancel={() => setDeleting(false)}
        />
      )}
    </FullPage>
  )
}
