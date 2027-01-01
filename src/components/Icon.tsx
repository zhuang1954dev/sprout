const PATHS = {
  plus: 'M12 5v14 M5 12h14',
  importFile: 'M3 5h18v14H3z M3 16l5-5 5 5 3-3 5 5',
  export: 'M3 5h18v14H3z M3 16l5-5 5 5 3-3 5 5',
  canvas: 'M12 3l9 5-9 5-9-5z M3 13l9 5 9-5',
  file: 'M6 3h8l4 4v14H6z M14 3v4h4',
  folder: 'M3 6h6l2 2h10v11H3z',
  pin: 'M9 4h6 M10 4v6l-3 4h10l-3-4V4 M12 14v6',
  more: 'M5 12h.01 M12 12h.01 M19 12h.01',
  menu: 'M4 6h16 M4 12h16 M4 18h16',
  delete: 'M4 7h16 M9 7V4h6v3 M6 7l1 13h10l1-13',
  collapse: 'M6 9l6 6 6-6',
  expand: 'M9 6l6 6-6 6',
  expandAll: 'M7 15l5 5 5-5 M7 9l5-5 5 5',
  collapseAll: 'M7 4l5 5 5-5 M7 20l5-5 5 5',
  undo: 'M9 14L4 9l5-5 M4 9h10a6 6 0 0 1 0 12h-3',
  redo: 'M15 14l5-5-5-5 M20 9H10a6 6 0 0 0 0 12h3',
  styleText: 'M5 6V4h14v2 M12 4v16 M9 20h6',
  styleBackground: 'M4 4h16v16H4z M4 14L14 4 M4 20L20 4 M10 20L20 10',
  styleBorder: 'M4 4h16v16H4z M8 8h8v8H8z',
  styleShape: 'M3 8h11v11H3z M14 14a6 6 0 1 0-5-6',
  arrowRight: 'M4 12h15 M14 7l5 5-5 5',
  arrowLeft: 'M20 12H5 M10 7l-5 5 5 5',
  arrowBoth: 'M4 12h16 M8 8l-4 4 4 4 M16 8l4 4-4 4',
  style: 'M12 3a9 9 0 1 0 0 18c1 0 1.5-.8 1.5-1.5 0-1.2-1-1.5-1-2.5s.8-2 2-2H17a4 4 0 0 0 4-4c0-4.4-4-8-9-8z',
  formula: 'M18 5H7l6 7-6 7h11',
  formulaInline: 'M3 12h4M17 12h4M10 9h4v6h-4z',
  formulaBlock: 'M4 5h16M7 9h10v6H7zM4 19h16',
  image: 'M4 5h16v14H4z M4 16l5-5 4 4 3-3 4 4',
  table: 'M4 5h16v14H4z M4 10h16 M4 14.5h16 M12 10v9',
  indent: 'M4 6h16 M11 12h9 M4 18h16 M4 9l3 3-3 3',
  outdent: 'M4 6h16 M11 12h9 M4 18h16 M7 9l-3 3 3 3',
  noteBelow: 'M4 5h16 M5 10v10 M9 10h11 M9 15h11 M9 20h7',
  noteParagraph: 'M4 5h16 M5 10v5 M9 10h11 M9 15h8 M4 20h16',
  noteLine: 'M4 5h16 M4 10h12 M5 15v5 M9 17.5h11',
  alignLeft: 'M4 6h16 M4 10h10 M4 14h16 M4 18h10',
  alignCenter: 'M4 6h16 M7 10h10 M4 14h16 M7 18h10',
  alignRight: 'M4 6h16 M10 10h10 M4 14h16 M10 18h10',
  link: 'M10 14a4 4 0 0 0 5.66 0l3-3a4 4 0 0 0-5.66-5.66l-1 1 M14 10a4 4 0 0 0-5.66 0l-3 3a4 4 0 0 0 5.66 5.66l1-1',
  copy: 'M9 9h11v11H9z M5 15H4V4h11v1',
  cut: 'M8.5 6a2.5 2.5 0 1 1-5 0a2.5 2.5 0 1 1 5 0 M8.5 18a2.5 2.5 0 1 1-5 0a2.5 2.5 0 1 1 5 0 M8 7.5L20 18 M8 16.5L20 6',
  paste: 'M9 4h6v3H9z M7 5H5v16h14V5h-2',
  moveUp: 'M12 19V5 M6 11l6-6 6 6',
  moveDown: 'M12 5v14 M6 13l6 6 6-6',
  moveTo: 'M4 12h14 M13 6l6 6-6 6 M4 5v14',
  unifyWidth: 'M3 5v14 M21 5v14 M7 12h10 M10 9l-3 3 3 3 M14 9l3 3-3 3',
  autoWidth: 'M4 6h16 M4 12h10 M4 18h7',
  zoomOut: 'M5 12h14',
  close: 'M6 6l12 12 M18 6L6 18',
  centerView: 'M4 9V4h5 M20 9V4h-5 M4 15v5h5 M20 15v5h-5 M9 10h6v4H9z',
  centerNode: 'M7 9h10v6H7z M12 2v4 M12 18v4 M2 12h2 M20 12h2',
  relation: 'M5 19C5 9 11 6 18 6 M14 2l4 4-4 4',
  note: 'M5 4h14v16H5z M8 9h8 M8 13h5',
  noteShowAll: 'M6 3h9l4 4v14H6z M9.5 9l3-2.5 3 2.5 M9.5 15l3 2.5 3-2.5',
  noteHideAll: 'M6 3h9l4 4v14H6z M9.5 7l3 2.5 3-2.5 M9.5 17.5l3-2.5 3 2.5',
  tag: 'M4 4h8l8 8-8 8-8-8z M8 8h.01',
  layout: 'M4 12h5 M9 12C12 12 12 6 15 6h5 M9 12C12 12 12 18 15 18h5',
  mindmap: 'M9 9h6v6H9z M2 5h3 M2 19h3 M19 5h3 M19 19h3 M5 5c3 0 1 5 4 6 M5 19c3 0 1-5 4-6 M19 5c-3 0-1 5-4 6 M19 19c-3 0-1-5-4-6',
  logic: 'M2 9h6v6H2z M8 12h13 M12 5v14 M12 5h9 M12 19h9',
  person: 'M16 8a4 4 0 1 1-8 0a4 4 0 1 1 8 0 M4 21c0-4 3.5-7 8-7s8 3 8 7',
  warning: 'M10.3 4.2 2.6 17.6A2 2 0 0 0 4.3 20.6h15.4a2 2 0 0 0 1.7-3L13.7 4.2a2 2 0 0 0-3.4 0z M12 9.5v4.5 M12 17.2v.01',
  source: 'M8 7l-5 5 5 5 M16 7l5 5-5 5 M14 4l-4 16',
  preview: 'M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z M15 12a3 3 0 1 1-6 0a3 3 0 1 1 6 0',
  split: 'M4 5h16v14H4z M12 5v14',
  dockRight: 'M4 5h16v14H4z M14 5v14',
  splitRows: 'M4 5h16v14H4z M4 12h16',
  editWay: 'M3 4h18v16H3z M14 9h4v7h-4z',
  functionBar: 'M3 4h18v16H3z M3 10h18 M6.5 7h2 M11 7h2 M15.5 7h2',
  bold: 'M7 5h6a3.5 3.5 0 0 1 0 7H7z M7 12h7a3.5 3.5 0 0 1 0 7H7z',
  italic: 'M10 5h8 M6 19h8 M14 5l-4 14',
  strike: 'M5 12h14 M16 7.5C15.4 6 14 5 12 5c-2.5 0-4 1.3-4 3 0 1.4.9 2.3 2.5 3 M8 16.5C8.6 18 10 19 12 19c2.5 0 4-1.3 4-3 0-.8-.3-1.5-.9-2',
  code: 'M9 8l-4 4 4 4 M15 8l4 4-4 4',
  codeBlock: 'M4 4h16v16H4z M10 9l-3 3 3 3 M14 9l3 3-3 3',
  map: 'M3 9h6v6H3z M15 3h6v6h-6z M15 15h6v6h-6z M9 12h3 M15 6h-3v12h3',
  search: 'M17 11a6 6 0 1 1-12 0a6 6 0 1 1 12 0 M15.5 15.5L20 20',
  lock: 'M6 11h12v9H6z M8.5 11V8a3.5 3.5 0 0 1 7 0v3',
  unlock: 'M6 11h12v9H6z M8.5 11V7.5a3.5 3.5 0 0 1 6.8-1',
  chevronUp: 'M6 15l6-6 6 6',
  chevronDown: 'M6 9l6 6 6-6',
  chevronLeft: 'M15 6l-6 6 6 6',
  chevronRight: 'M9 6l6 6-6 6',
  sliders: 'M4 7h9 M17 7h3 M4 17h3 M11 17h9 M15 5v4 M9 15v4',
  check: 'M5 12.5l4.5 4.5L19 7.5',
  filter: 'M4 5h16l-6 7.5V19l-4-2v-4.5z',
  folderScope: 'M3 6h6l2 2h10v11H3z M13 13.5a1 1 0 1 1-2 0a1 1 0 1 1 2 0',
  back: 'M19 12H5 M11 6l-6 6 6 6',
  gear: 'M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6 M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z',
  folderAdd: 'M3 6h6l2 2h10v11H3z M12 11v5 M9.5 13.5h5',
  rename: 'M4 20l1-5L16 4l4 4L9 19z',
  palette: 'M12 3a9 9 0 1 0 0 18c2 0 1.5-2 1.5-3s1-2 2.5-2H18a3 3 0 0 0 3-3c0-5-4-10-9-10 M8 10h.01 M12 7h.01 M16 10h.01',
  maximize: 'M14 4h6v6 M20 4l-7 7 M10 20H4v-6 M4 20l7-7',
  restore: 'M20 10h-6V4 M14 10l7-7 M4 14h6v6 M10 14l-7 7',
  convert: 'M4 8h13 M14 5l3 3-3 3 M20 16H7 M10 13l-3 3 3 3',
  markdown: 'M2 5h20v14H2z M6 15V9l3 3.5L12 9v6 M17 9v6 M15 13l2 2 2-2',
} as const

export type IconName = keyof typeof PATHS

/** 線條圖示，顏色跟隨文字 */
export function Icon({ name, size = 20 }: { name: IconName; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={name === 'more' ? 2.6 : 1.7}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className="flex-none"
    >
      <path d={PATHS[name]} />
    </svg>
  )
}
