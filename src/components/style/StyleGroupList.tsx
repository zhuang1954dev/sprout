import type { ReactNode } from 'react'
import type { StyleGroup, StyleItem } from './styleItems'
import { STYLE_GROUPS } from './styleItems'

interface Props {
  /** 各組的內容 */
  children: (items: readonly StyleItem[], group: StyleGroup) => ReactNode
}

/** 四組全部列出，每組以標題區分（例如三組都有「顏色」） */
export function StyleGroupList({ children }: Props) {
  return (
    <>
      {STYLE_GROUPS.map(({ group, label, items }) => (
        <section key={group} aria-label={label}>
          <h3 className="m-0 px-3.5 pt-2.25 pb-0.5 text-14 font-semibold mobile:px-2.5">{label}</h3>
          {children(items, group)}
        </section>
      ))}
    </>
  )
}
