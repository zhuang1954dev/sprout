# 0016 Markdown 轉換抽成獨立模組

- 狀態：已採用
- 日期：2026-12-27
- 相關：#464、#465、#466、#467、#468、#469、#470、#471、#472、#473

## 背景

Markdown 轉換要給使用者自己的其他工具使用，之後搬到獨立 repo（#464）。目前轉換邏輯在 `src/export/markdownDoc.ts`、`src/export/markdownCanvases.ts`，直接依賴 Sprout 的 `Canvas`、`ClipNode`、標籤與畫布連結。

## 選項

- 語法範圍（#465）：A 只處理標準 Markdown，Sprout 用法放轉接層；B 標籤、錨點也放進模組，做成選項
- 輸出結構（#466）：A 標準文件結構；B 心智圖節點樹
- 重構範圍（#467）：A 只處理 Markdown；B `src/` 全部依功能拆成模組
- 模組目錄（#468）：A `src/modules/markdown/`；B `packages/markdown/`（npm workspaces）
- 轉接層位置（#469）：A 改寫現有 `markdownDoc.ts`、`markdownCanvases.ts`；B 新增 `src/export/markdown/`
- UI 元件（#470）：A 模組不包含；B 可包含 React 元件
- 文件結構型別（#471）：A 自訂精簡型別；B mdast
- 行內語法與表格（#472）：A 不解析，保留原文；B 解析，並把 `inlineMarks.ts`、`table.ts` 搬進模組
- `\$` 的處理（#473）：A 放在轉接層；B 做成公式擴充功能的選項

## 決定

- 模組只處理 CommonMark：標題、段落、清單、引用、程式碼區塊、圖片與跳脫；公式、表格、刪除線為擴充功能，預設關閉（#465、#472）
- 行尾 `#標籤`、錨點 `<a id>`、引用轉成備註、畫布連結，以及文件結構與節點樹的互轉，放在轉接層（#465、#466）
- 這次只處理 Markdown，`src/` 其他程式記在 #474（#467）
- 模組目錄 `src/modules/markdown/`（#468）；轉接層為改寫後的 `markdownDoc.ts`、`markdownCanvases.ts`（#469）；模組不包含 UI（#470）
- 文件結構用自訂精簡型別，行內內容同時提供原文與解析結果；模組只給使用者自己的工具使用，不相容外部格式（#471、#472）
- 公式擴充功能提供「把 `\$` 當成公式記號」選項，Sprout 套用時啟用（#473）

## 後果

- 模組不可 import Sprout 的程式，以 Vitest 測試檢查 import 邊界（`module-workflow.md` §6）
- Sprout 顯示端在 #464 最後一批改用模組之前，行內解析有兩份實作，以一致性測試比對結果
- 搬到獨立 repo 時的發佈方式、版本號、repo 名稱、是否保留 git 歷史尚未決定
