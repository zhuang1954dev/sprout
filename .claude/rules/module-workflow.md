# 模組化開發

Sprout 中可給其他工具重用的功能以「模組」開發，目標是模組目錄能整包搬到獨立 repo，不需改寫模組內的程式。本檔為 Sprout 專屬，不同步到 `claude-config`。

## 1. 目的與適用範圍

- 適用：會被其他工具重用的功能，清單見 §8。例：Markdown 與標準文件結構的互轉。
- 不適用：只服務 Sprout 的程式（畫面、store、IndexedDB 存取、同步），維持 `CLAUDE.md`「目錄結構」的分層。
- 新功能要不要做成模組，在 `/req` 規劃時提出，確認後才列入 §8。
- 模組只給使用者自己的工具使用；API 依自己工具的需求設計，不為外部格式調整，其他人要使用時配合模組。例：Markdown 模組的文件結構用自訂型別，不相容 mdast（#471）。

## 2. 模組位置

- 模組目錄：`src/modules/<模組名稱>/`，入口為 `src/modules/<模組名稱>/index.ts`。例：`src/modules/markdown/index.ts`。
- 一個模組一個目錄，目錄名稱即模組名稱，使用英文 kebab-case。

## 3. 對外介面

- 每個模組只有一個入口檔（`index.ts`），只匯出對外公開的函式與型別。
- 模組外的程式只能從入口 import，不可直接引用模組內的其他檔案。
  - 可以：`import { parseMarkdown } from '../modules/markdown'`
  - 不可以：`import { parseMarkdown } from '../modules/markdown/parse'`
- 入口匯出的函式與型別即模組的 API；變更 API 時，同一個 commit 更新所有呼叫端。

## 4. 依賴方向

- 模組只可依賴：同模組內的檔案、其他模組的入口、模組自己的第三方套件。
- 模組不可 import Sprout 的 `src/core/`、`src/store/`、`src/components/`、`src/storage/`、`src/export/`、`src/sync/`。
  - 例：Markdown 模組不可使用 `src/core/model.ts` 的 `Canvas`，改用模組自己定義的文件結構型別。
- 模組只實作通用的標準規格，不帶入 Sprout 的特殊用法；通用但非標準的擴充語法以擴充功能提供，預設關閉，由呼叫端啟用。
  - 例：Markdown 模組只處理 CommonMark 語法；公式 `$...$` 是擴充功能；行尾 `#標籤` 是 Sprout 的用法，放在轉接層。
- Sprout 專屬的轉換放在 Sprout 端的轉接層，由轉接層呼叫模組。
  - 例：文件結構與心智圖節點樹的互轉、引用 `> ` 轉成備註、行尾 `#標籤`、錨點 `<a id>`、畫布連結的解析與還原。
  - 轉接層位置：放在 Sprout 原本負責該功能的分層。例：Markdown 的轉接層為 `src/export/markdownDoc.ts`、`src/export/markdownCanvases.ts`。

## 5. 模組內容要求

- 純邏輯，不依賴 React、DOM、IndexedDB 或瀏覽器 API。
- 模組不包含 UI 元件；畫面留在 Sprout 的 `src/components/`，透過轉接層使用模組。例：Markdown 視窗 `MarkdownPanel.tsx` 不搬進模組。
- 型別由模組自己定義，不引用 Sprout 的型別。
- 每個對外函式都要有單元測試，測試檔放在模組目錄內，只透過入口測試對外行為。
- 介面文字（錯誤訊息等）由呼叫端提供或轉換，模組不寫死顯示給使用者的文字。

## 6. 邊界檢查

- §3 與 §4 的 import 限制以自動檢查驗證，納入 `npm test`；違反時檢查失敗，不可跳過或關閉檢查。
- 只有 `src/modules/` 內有模組時需要；目前沒有模組，檢查已移除。建立下一個模組時，從 #476 的 commit 取回 `src/modules/boundary.test.ts`，並把其中的 `markdown` 換成新模組。
- 例：`src/components/MarkdownPanel.tsx` 引用 `src/modules/markdown/parse.ts` 時，檢查失敗並列出違規的檔案與 import。

## 7. 獨立成 repo 的流程

1. 搬出條件：模組在 Sprout 內通過 §6 的邊界檢查，且 Sprout 只透過入口與轉接層使用該模組。
2. 新 repo：以模組名稱命名，建立時使用 private；套件名稱為 `@zhuang1954dev/<模組名稱>`。
3. git 歷史：保留模組目錄的 commit、作者與日期，標題中的 issue 編號改寫成完整名稱，例如 `(#482)` 改成 `(zhuang1954dev/sprout#482)`（#497）。
4. 發佈方式：在新 repo 執行 `npm pack` 打包成 `.tgz`，放進 Sprout 的 `vendor/`（[ADR 0017](../../docs/adr/0017-vendored-module-package.md)）。Sprout 是 public repo，放進來的版本會公開。
5. 版本號：語意化版本，從 `0.1.0` 開始；只修正錯誤加第三碼，新增或變更 API 加第二碼，升到 `1.0.0` 的時間由使用者決定（#495）。
6. Sprout 引用方式：`package.json` 以 `file:` 依賴打包檔，刪除 Sprout 內的模組目錄，import 改指向套件，例如 `import { parseMarkdown } from '@zhuang1954dev/markdown'`。
7. 更新版本：把新的打包檔放進 `vendor/`、刪除舊檔，執行 `npm install ./vendor/<打包檔>`，和呼叫端的修改放在同一個 commit。
8. 搬出後，該模組的開發在新 repo 進行；§8 的狀態改為「已獨立」並附 repo 名稱。

## 8. 模組清單

| 模組 | 用途 | 狀態 |
|---|---|---|
| `markdown` | Markdown 與標準文件結構（標題、段落、清單、引用、程式碼區塊、圖片）互轉；行內語法（粗體、斜體、行內程式碼、連結）同時提供原文與解析結果；擴充功能：公式、表格、刪除線 | 已獨立（[zhuang1954dev/markdown](https://github.com/zhuang1954dev/markdown)） |

狀態：`規劃中`（尚未搬入模組目錄）、`開發中`（在 Sprout 內，通過邊界檢查）、`已獨立`（已搬到獨立 repo）。
