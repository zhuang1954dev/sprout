/** 片段在所屬 InlineContent.source 中的範圍 [start, end)，含記號 */
export interface SourceRange {
  start: number
  end: number
}

/** 行內片段：前六種為 CommonMark，formula、strikethrough 需啟用擴充功能 */
export type Inline = SourceRange &
  (
    /** text 等於原文的 [start, end)；跳脫用的 \ 不屬於任何片段，前後分成兩段 */
    | { type: 'text'; text: string }
    | { type: 'bold'; children: Inline[] }
    | { type: 'italic'; children: Inline[] }
    | { type: 'code'; text: string }
    /** url 為網址原文，是否安全由呼叫端判斷（見 MarkdownOptions.isLink） */
    | { type: 'link'; url: string; children: Inline[] }
    | { type: 'image'; path: string; alt: string }
    /** display 為 true 時是區塊公式 $$...$$，否則為行內公式 $...$；latex 為記號之間的內容 */
    | { type: 'formula'; latex: string; display: boolean }
    | { type: 'strikethrough'; children: Inline[] }
  )

/** 行內內容，輸出時以 source 為準：例如原文 `**重要** 事項`，解析結果為粗體「重要」與文字「 事項」 */
export interface InlineContent {
  source: string
  inline: Inline[]
}

export interface Heading {
  type: 'heading'
  level: 1 | 2 | 3 | 4 | 5 | 6
  content: InlineContent
}

export interface Paragraph {
  type: 'paragraph'
  content: InlineContent
}

export interface ListItem {
  /** 項目記號：`-`、`*`、`+`、`1.`、`1)` 等 */
  marker: string
  /** 記號前的縮排寬度（tab 算 2），只供解析後參考，輸出時依層級決定縮排 */
  indent: number
  /** 第一個段落從記號那一行開始；記號後面沒有文字、下一行才是段落時，段落的 source 以換行開頭 */
  children: Block[]
}

export interface List {
  type: 'list'
  ordered: boolean
  items: ListItem[]
}

export interface Quote {
  type: 'quote'
  /** 各行去掉 `>` 與其後一個空白的原文；輸出時以此為準，children 是它的解析結果 */
  source: string
  children: Block[]
}

export interface CodeBlock {
  type: 'code'
  /** 開頭記號：3 個以上的 ` 或 ~ */
  fence: string
  /** 開頭記號後面的語言名稱，沒有時為空字串 */
  language: string
  /** 記號行之間的原文，每行都以換行結尾；沒有內容時為空字串 */
  text: string
}

export type TableAlign = 'left' | 'center' | 'right'

/** 需啟用 table 擴充功能；儲存格的 source 保留 `\|`，inline 中為 `|` */
export interface Table {
  type: 'table'
  /** 各欄對齊，數量等於 header */
  aligns: TableAlign[]
  header: InlineContent[]
  /** 各列的儲存格，比 header 少時補空白；比 header 多的保留在後面，不屬於任何一欄 */
  rows: InlineContent[][]
}

/** 儲存格在原文中的範圍：start、end 為去掉前後空白的內容，cellStart 為前一個 `|` 之後（含空白） */
export interface CellRange extends SourceRange {
  cellStart: number
}

/** 表格在原文中的範圍（不含最後一列的換行）；各列的儲存格數量規則同 Table，補上的空白儲存格位於該列結尾 */
export interface TableRange extends SourceRange {
  aligns: TableAlign[]
  header: CellRange[]
  rows: CellRange[][]
}

export type Block = Heading | Paragraph | List | Quote | CodeBlock | Table

export interface MarkdownDocument {
  blocks: Block[]
}

/** 公式在原文中的範圍（含記號）；latex、display 同行內片段的 formula */
export interface FormulaRange extends SourceRange {
  latex: string
  display: boolean
}

/** splitCodeBlocks 切出的一段：code 為 true 時是程式碼區塊（含記號行） */
export interface CodePart {
  code: boolean
  /** 程式碼區塊有結尾記號行；其他文字為 false */
  closed: boolean
  text: string
}

/** 解析選項；CommonMark 以外的擴充功能沒有指定時一律關閉 */
export interface MarkdownOptions {
  /** 圖片 ![替代文字](路徑)；設為 false 時 `![` 是一般文字，例如 `![甲](a)` 為文字 `!` 與連結「甲」；預設 true */
  image?: boolean
  /** 判斷 [文字](網址) 是否為連結，target 為 ( ) 之間的原文；回傳 false 時整段是一般文字；沒有指定時都是連結 */
  isLink?: (target: string) => boolean
  /** 公式 $...$、\(...\)、$$...$$、\[...\]，輸出時文字中的 $ 寫成 \$；預設 false */
  formula?: boolean
  /** 解析前先把程式碼區塊以外的 \$ 換成 $（source 也是換過的內容），只在 formula 啟用時有作用；預設 false */
  escapedDollarAsFormula?: boolean
  /** GFM 表格；預設 false */
  table?: boolean
  /** GFM 刪除線 ~~文字~~；預設 false */
  strikethrough?: boolean
}

/** 解析整份 Markdown */
export type ParseMarkdown = (text: string, options?: MarkdownOptions) => MarkdownDocument

/** 只解析一段行內內容 */
export type ParseInline = (source: string, options?: MarkdownOptions) => InlineContent

/** 文件結構輸出為 Markdown */
export type StringifyMarkdown = (document: MarkdownDocument, options?: MarkdownOptions) => string
