export type Layout = 'mindmap' | 'logic'

/** 編輯時節點置中：不鎖定、鎖定並在結束後回到編輯前的畫面、鎖定並在結束後停在編輯時的畫面 */
export type EditLock = 'none' | 'return' | 'stay'

export const EDIT_LOCKS: readonly EditLock[] = ['none', 'return', 'stay']

export type NodeShape = 'rounded' | 'rect' | 'ellipse' | 'underline'

export type BorderStyle = 'solid' | 'dashed' | 'dotted'

/** 框線粗細（px）；0 為無框線 */
export type BorderWidth = 0 | 1 | 2 | 3

/** 文字對齊 */
export type TextAlign = 'left' | 'center' | 'right'

export interface NodeStyle {
  background?: string
  color?: string
  fontSize?: number
  shape?: NodeShape
  borderColor?: string
  borderWidth?: BorderWidth
  borderStyle?: BorderStyle
  align?: TextAlign
}

export interface TextSegment {
  type: 'text'
  /** 可含換行 */
  text: string
}

export interface FormulaSegment {
  type: 'formula'
  latex: string
  /** 區塊公式（`$$...$$`，display mode）；行內公式沒有此欄位 */
  display?: true
}

export interface ImageSegment {
  type: 'image'
  assetId: string
  width: number
  height: number
}

/** 節點內容片段，依序行內排列 */
export type Segment = TextSegment | FormulaSegment | ImageSegment

export interface MindNode {
  id: string
  parentId: string | null
  children: string[]
  content: Segment[]
  collapsed: boolean
  style: NodeStyle
  /** 備註，格式同節點內容；沒有備註時省略 */
  note?: Segment[]
  /** 備註的類型 ID（見帳號的備註類型設定）；無類型時省略 */
  noteType?: string
  /** 備註的展開狀態：展開時為 shown，收起時省略 */
  noteDisplay?: 'shown'
  /** 備註自己的樣式，覆蓋類型樣式；沒有設定的項目沿用類型樣式，全部沿用時省略 */
  noteStyle?: NodeStyle
  /** 貼上的標籤 ID（見檔案的標籤清單），依加入順序；沒有標籤時省略 */
  tags?: string[]
  /** 固定寬度（px，含內距與框線），文字超過時換行；依內容自動計算時省略 */
  width?: number
  updatedAt: number
}

export interface Point {
  x: number
  y: number
}

/** 關聯線箭頭：無、指向目標、指向起點、雙向 */
export type ArrowDirection = 'none' | 'target' | 'source' | 'both'

export interface RelationStyle {
  color?: string
  arrow?: ArrowDirection
  lineStyle?: BorderStyle
}

/** 同一張畫布上連接兩個節點的關聯線，和父子關係無關 */
export interface Relation {
  id: string
  sourceId: string
  targetId: string
  /** 起點、終點把手相對於該端節點中心的位置；沒有時為自動弧線 */
  sourceControl?: Point
  targetControl?: Point
  /** 線上的文字；空字串為沒有標籤 */
  label: string
  /** 標籤在線上的位置：0 為起點、1 為終點；沒有時在中間 */
  labelPosition?: number
  style: RelationStyle
  /** 備註，格式同節點內容；沒有備註時省略 */
  note?: Segment[]
  /** 備註的類型 ID（見帳號的備註類型設定）；無類型時省略 */
  noteType?: string
  /** 備註的展開狀態：展開時為 shown，收起時省略 */
  noteDisplay?: 'shown'
  /** 備註自己的樣式，覆蓋類型樣式；全部沿用類型樣式時省略 */
  noteStyle?: NodeStyle
  updatedAt: number
}

/** 一張獨立的心智圖 */
export interface Canvas {
  id: string
  title: string
  rootId: string
  nodes: Record<string, MindNode>
  /** 關聯線，以 ID 為鍵；沒有關聯線時可省略 */
  relations?: Record<string, Relation>
  layout: Layout
  /** 這個畫布的「編輯時節點置中」；跟著全域設定時省略 */
  editLock?: EditLock
  updatedAt: number
}

/** 檔案的標籤：節點只記 ID，名稱與顏色記在這裡，改名、改色套用到所有畫布 */
export interface Tag {
  id: string
  /** 不含空白，最多 20 個字；不分大小寫不重複 */
  name: string
  color: string
  /** 所屬類型 ID（見檔案的類型清單）；沒有指定或類型已不存在時使用預設類型 */
  typeId?: string
  updatedAt: number
}

/** 標籤膠囊的位置：節點內、節點外的上下左右，或中線對齊節點的上、下框線 */
export type TagPlacement =
  | 'inside-top'
  | 'inside-bottom'
  | 'inside-left'
  | 'inside-right'
  | 'outside-top'
  | 'outside-bottom'
  | 'outside-left'
  | 'outside-right'
  | 'border-top'
  | 'border-bottom'

/** 膠囊在所在位置的對齊：上下方為靠左、置中、靠右；左右邊為靠上、置中、靠下 */
export type TagAlign = 'start' | 'center' | 'end'

/** 膠囊形狀；node 為跟節點相同 */
export type TagShape = 'node' | NodeShape

export interface TagTypeStyle {
  placement: TagPlacement
  align: TagAlign
  shape: TagShape
  borderWidth: BorderWidth
  borderStyle: BorderStyle
  /** true：標籤顏色當底色；false：只用標籤顏色畫框與字 */
  fill: boolean
  fontSize: number
}

/** 檔案的標籤類型：決定膠囊的位置與樣式 */
export interface TagType {
  id: string
  /** 不能空白、最多 20 個字；不分大小寫不重複 */
  name: string
  style: TagTypeStyle
  updatedAt: number
}

/** 一個檔案有一個以上的畫布，陣列順序即分頁順序 */
export interface MindFile {
  id: string
  title: string
  canvases: Canvas[]
  /** 標籤清單，以 ID 為鍵；沒有標籤時可省略 */
  tags?: Record<string, Tag>
  /** 標籤類型清單，以 ID 為鍵；省略時只有預設類型「一般」 */
  tagTypes?: Record<string, TagType>
  /** 預設類型與指定的時間；省略時為「一般」 */
  defaultTagType?: { id: string; updatedAt: number }
  /** 所屬資料夾 ID；不放資料夾時省略 */
  folderId?: string
  /** 釘選；沒有釘選時省略 */
  pinned?: boolean
  /** 所屬資料夾或釘選最後修改的時間（不影響 updatedAt）；沒改過時省略 */
  organizedAt?: number
  createdAt: number
  updatedAt: number
}

/** 資料夾：只有一層，只放檔案；檔案以 folderId 指向資料夾 */
export interface Folder {
  id: string
  name: string
  /** 圖示顏色；沒有設定時省略 */
  color?: string
  /** 釘選；沒有釘選時省略 */
  pinned?: boolean
  createdAt: number
  updatedAt: number
}
