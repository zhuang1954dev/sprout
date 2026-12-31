# Sprout

個人使用的網頁版心智圖工具，桌面與手機瀏覽器都能使用全部功能。

任務以 GitHub Issues 管理，規則見 [.claude/rules/issue-workflow.md](.claude/rules/issue-workflow.md)

## 核心原則

- 以模組化、可維護、可重用為開發原則
- 以提供良好的 UX 體驗為優先：規劃、提出選項與實作時，先比較使用者實際操作的結果（要按幾次、會不會遮住內容、要不要重新輸入、手機能不能完成同樣的操作），再決定做法
- 不可只用「和現在相同」「實作較簡單」當作推薦理由。例：切換畫布後要不要清除搜尋，要比較清除與保留時各要多做哪些操作，不能因為現在會清除就推薦清除
- 按鍵衝突時，最後打開的優先：同一個按鍵有多個地方可以作用時，只作用在最後打開的那一個，關閉後回到前一個。例：選取節點後打開「⋯」，方向鍵在「⋯」裡移動，關閉後才移到其他節點。按 Esc 也依開啟順序由後往前關閉，一次只關一層。例：搜尋時打開「標籤」選單，第一次按 Esc 關閉選單並保留關鍵字，第二次才結束搜尋

## 技術選型

- React + TypeScript + Vite
- 測試：Vitest
- 數學公式：KaTeX（LaTeX 語法）
- 資料儲存：瀏覽器 IndexedDB
- 樣式：Tailwind CSS v4（[ADR 0001](docs/adr/0001-tailwind-css.md)）

## 目錄結構

- `src/core/`：心智圖資料模型、節點操作、版面計算（純邏輯，不依賴 React，需有單元測試）
- `src/components/`：React UI 元件
- `src/store/`：應用狀態與復原／重做
- `src/storage/`：資料存取層
- `src/export/`：匯入／匯出（JSON、Markdown）
- `src/modules/`：可給其他工具重用的模組（純邏輯，規則見 [.claude/rules/module-workflow.md](.claude/rules/module-workflow.md)）；目前沒有模組，建立下一個時才會出現
- `vendor/`：已搬到獨立 repo 的模組打包檔，不直接修改內容（[ADR 0017](docs/adr/0017-vendored-module-package.md)）
- `docs/specs/`：功能規格，一個功能一份，只寫現況（格式見 `.claude/skills/req/templates/spec.md`）
- `docs/adr/`：架構決策紀錄（格式與觸發條件見 `.claude/skills/req/templates/adr.md`與本檔的「專案專屬（不同步）」）

## 開發規範

- 資料存取一律透過 `src/storage/` 的介面，元件不直接呼叫 IndexedDB（之後接雲端同步時只換實作）
- 節點與檔案使用唯一 ID 與更新時間戳記（為未來同步預留）
- 所有修改心智圖的操作都要經過 store，才能納入復原／重做
- 介面文字使用繁體中文
- 提示訊息使用 toast，不使用 `window.alert`
- 所有功能須同時支援滑鼠鍵盤與觸控
- 任何功能都不以空白鍵表示新增（新增一律用 Enter 或按鈕）
- 所有功能都要能設定快捷鍵：新增功能時，在 `src/core/shortcuts.ts` 的 `SHORTCUTS` 登記動作（情境、名稱、預設按鍵），並同步更新 `docs/specs/shortcuts.md` 的預設按鍵表（測試會比對兩者，不一致即失敗）；使用者可在快捷鍵設定自訂；預設按鍵可以是「無」。預設按鍵只在有通用軟體慣例、且不撞瀏覽器保留鍵時才給，其餘為「無」。固定按鍵的例外見 `docs/specs/shortcuts.md`「不包含」
- 快捷鍵可由使用者自訂，對話、規格與設計提到快捷鍵時，一律寫快捷鍵的動作名稱（同 `docs/specs/shortcuts.md` 預設按鍵表），不寫按鍵名稱；預設按鍵只寫在該表。例：寫「按『增加縮排』快捷鍵」，不寫「按 Tab」。不能自訂的固定按鍵（例如 Esc）直接寫按鍵名稱
- 顏色、圓角、間距統一用 `src/index.css` 的 `@theme` token，元件不寫死數值（[ADR 0001](docs/adr/0001-tailwind-css.md)）
- 圖示以內嵌 SVG 繪製，不引入圖示套件
- 可給其他工具重用的功能以模組開發，規則見 [.claude/rules/module-workflow.md](.claude/rules/module-workflow.md)（[ADR 0016](docs/adr/0016-markdown-module.md)）

## Commit 規範

- 格式：`<type>(<scope>): <subject>`，scope 可省略
- type 限用：init、feat、fix、refactor、perf、docs、test、build、ci、chore、revert
- subject 不超過 72 個字元

## Issue 設定

- scope label：
  - `scope:core`：資料模型與版面計算（`src/core/`）
  - `scope:components`：React 介面元件（`src/components/`）
  - `scope:store`：應用狀態與復原重做（`src/store/`）
  - `scope:storage`：本機資料存取（`src/storage/`）
  - `scope:export`：匯入匯出（`src/export/`）
  - `scope:sync`：跨裝置同步（`src/sync/`）
  - `scope:modules`：可重用模組（`src/modules/`、`vendor/`）

## req 設定

- 模組規範：停用
- 定版：否
  - 否：不考慮舊資料與相容性（不做資料遷移、不相容舊版格式）
  - 是：變更資料格式或儲存方式時，先詢問是否需要保留舊資料或相容舊版，確認後才納入

## 專案專屬（不同步）

以下內容只在本專案有效，不同步到 `claude-config`。

- `.claude/rules/module-workflow.md`：Sprout 專屬規則檔，`claude-config` 不放同名檔案

### ADR 觸發條件

- 資料格式變更：`src/core/model.ts` 的型別、IndexedDB 資料庫名稱或結構、Firestore 路徑或文件結構
- 同步或合併規則變更：`src/sync/`、`src/core/mergeFile.ts`

### UI 驗收條件

- 桌面與手機皆可操作
