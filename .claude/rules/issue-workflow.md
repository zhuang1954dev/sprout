# Issue 工作流程

任務與 bug 一律以 GitHub Issues 管理（repo 為目前目錄的 git remote）。專案專屬設定（scope label 等）見專案 `CLAUDE.md` 的 `## Issue 設定`。`/req`、`/bugfix` 與手動開發都依此規則。

## 1. Issue 類型與內文

| 類型 | 用途 | label |
|---|---|---|
| 需求 issue | 一個需求，作為 parent | `enhancement`＋`scope:*` |
| task issue | 需求拆出的一件事，以 sub-issue 掛在需求 issue 下 | `enhancement` 或 `documentation`＋`scope:*` |
| bug issue | 一個 bug，格式見 `/bugfix` | `bug`＋`scope:*` |
| 討論 issue | 一個待討論的議題，以 sub-issue 掛在需求 issue 或 bug issue 下，規則見 §4 | `question`＋`scope:*` |

- 標題寫「要做的事」，不加 Tn 編號；issue 編號即唯一識別。

需求 issue 內文：

```markdown
## 需求

<一句話需求描述>

## 規格變更

- [<功能>.md](<連結>)
  - 新增：<條目>
  - 修改：<原條目> → <新條目>
  - 移除：<條目>

## 本次不包含

- <這次不做、之後可能做的事>（沒有則省略此段）
```

- 「規格變更」列出這次需求對功能規格（`docs/specs/<功能>.md`）的差異；功能規格本身與程式在同一個 commit 更新，格式見 `/req` 的 `spec.md`。

task issue 內文：

```markdown
## 內容

<要做的事>

## 驗收條件

- [ ] <可驗證的完成條件>
- [ ] <專案 `CLAUDE.md`「專案專屬（不同步）」的 `### UI 驗收條件`，一條一行>（涉及 UI 且有此段落時）
- [ ] 畫面配置與操作依原型 [<頁面>.html](docs/prototype/<頁面>.html)（涉及 UI 且專案有 `docs/prototype/` 時）

## 依賴

- #<編號>（沒有則省略此段）
```

討論 issue 標題為「討論：<議題>」，內文：

```markdown
## 問題

<要決定的事，附一個具體例子>

## 選項

- A（推薦）：<做法、結果、推薦理由>
- B：<做法、結果>

## 影響

- <會受影響的 task、步驟或功能規格>

## 結論

未決定
```

## 2. Labels

- 類型：建立 issue 前先讀取 repo 現有的 label，依 label 的說明選一個最符合的類型。
- 範圍：`scope:*`，清單見專案 `CLAUDE.md` 的 `## Issue 設定`；依修改的目錄，可多選。
- `needs-confirmation`：產出需要使用者核對。
- `wontfix`：決定不處理。
- `watching`：已修正一部分，觀察是否再發生。`/req` 與 `/bugfix` 開始時只列出編號，不檢查是否完成、不詢問是否執行，也不算進行中的需求或 bug；使用者移除 label 或指定編號後才處理。
- `on-hold`：暫緩處理。不討論、不修改、不執行，也不主動提起；使用者移除 label 或指定編號後才處理。
- 現有 label 都不符合 issue 的性質時，在建立 issue 前主動提議新增 label（名稱、用途、套用到哪些 issue），確認後才建立；不可直接改用最接近的 label。例：要建立一種新性質的 issue，repo 中沒有對應的 label 時，先提議新增，不直接標成 `enhancement`。

## 3. 進度與確認

- issue 開啟＝未完成；以 completed 關閉＝完成。
- 需求進度看需求 issue 的 task issue 完成數，不計入討論 issue（帶 `question` label 的 sub-issue）。
- 勾選框只在使用者確認後才打勾。
- 需要使用者核對的 issue 加上 `needs-confirmation`；使用者核對確認後移除。
- 核對發現問題：重新開啟 issue，在同一個 issue 修正。
- 執行中發現 issue 需要拆分、調整或新增，先提議，確認後才修改。
- 使用者在執行中提出新內容時，動手前先說明屬於哪一類，並等使用者決定：
  - 新功能（例如新增一個按鈕或視窗），或會修改需求 issue 既有條目的需求變更：推薦以 `/req` 處理。
  - 修正目前批次引入的問題，或調整目前 task 的畫面細節（例如欄寬、顏色）：在批次 branch 直接修改（子對話開發的批次由子對話修改，見 §8）；專案有 `docs/prototype/` 時，調整畫面的同一個 commit 也修改對應的原型。
  - 例：#19 進行中提出「明細在獨立視窗開啟」屬於新功能，先說明並推薦 `/req`；提出「左側欄位加寬」屬於畫面細節，不走 `/req`，在批次 branch 修改。

## 4. 討論

- 有待討論的議題時，先把目前找到的議題全部建立成討論 issue，再開始討論。一個議題一個 issue；建立時不另外確認，建立後列出編號與標題。
- 待討論的議題：需要使用者決定，而且會改變功能、畫面、資料或範圍的事。以下不建立討論 issue：技術做法（由 Claude 決定）、流程中固定的確認（例如「確認 issue 清單」「確認 push」）。
- 一次討論一個 issue。使用者決定後，把結論寫進該 issue 的「結論」，更新受影響的 issue 內文，再以 completed 關閉，接著討論下一個。
- 同一個需求或 bug 還有開啟中的討論 issue 時，不開始執行：需求不執行任何 task，bug 不執行下一個步驟。使用者指定可以先做的 task 或步驟除外，只執行指定的項目。檢查與 code review 建立的討論 issue（§8）也除外，不暫停開發。
- 執行中發現新的議題時，先建立討論 issue，暫停後續的 task 或步驟，討論完再繼續。
- 例：需求 #105 有「IDENTITY 數值不同時怎麼處理」與「sequence 的執行順序」兩個議題，先建立兩個討論 issue，兩個都關閉後才執行第一個 task；使用者說「#106 可以先做」時，只執行 #106。

## 5. 開發流程

- 需求：一個批次（milestone）對應一個 branch、一個 PR；PR 內文每個 task 一行 `Closes #<編號>`，合併後 issue 自動關閉。
- bug：一個 bug issue 對應一個 branch、一個 PR，PR 內文寫 `Closes #<編號>`。批次 branch 尚未合併時發現由該批引入的問題，直接在批次 branch 修正，不另建 bug issue；檢查與 code review 找到的問題除外，依 §8 建立 issue，仍在批次 branch 修正。
- 需求批次一個 milestone 一個 branch，命名 `claude/milestone-<編號>-<英文主題>`；bug 與單獨的 issue 一個 issue 一個 branch，命名 `claude/issue-<編號>-<英文主題>`。同一個 session 可切換不同 branch，各自開 PR。
- commit subject 結尾加 `(#<編號>)`，整個 subject 仍不超過 72 個字元。
- 需求一律以 milestone 分批，命名 `<需求標題>：<批次目標>`；切分規則見 `/req` 的 `issue-plan.md`。例外：`/req` 簡易流程的需求只開一個 issue，依單獨 issue 處理。
- GitHub 操作一律使用 REST（`gh api`），不使用 `gh api` 以外的 `gh` 子指令與 GraphQL，確保所有環境都能執行。
- 不直接 push 到 `main`、不 force push；push 被拒絕時，先 fetch 再 merge 遠端的 commit，不 rebase。
- 以上兩條限制由 `.claude/hooks/guard-github.mjs` 檢查。
- 沒有使用者明確要求時，不開 PR。
- 開 PR 後，環境有 PR 訂閱工具（`subscribe_pr_activity`）時，立即訂閱該 PR 的動態，不另外詢問；沒有此工具的環境略過。收到事件時仍依本規則處理（push 前確認、不自行合併）；PR 合併或關閉後取消訂閱。
- PR 開啟後再 push commit 時，若 commit 讓 PR 內文與程式不一致，push 的待辦一併列出 PR 內文更新，「確認」時同時執行。
- Project 看板由使用者在 GitHub 網頁管理，Claude 不操作；issue 由 Auto-add 自動加入。
- 掛 sub-issue：`gh api -X POST repos/{owner}/{repo}/issues/<需求編號>/sub_issues -F sub_issue_id=<task 的 id>`（`{owner}/{repo}` 由 `gh` 自動從 git remote 帶入；`id` 不是編號，從 issue 的 `.id` 取得）。

## 6. 交接

使用者輸入「交接」時，在需求 issue 或 bug issue 留言：

```markdown
### 交接備註（YYYY-MM-DD）

- 進行中：<目前在哪個 issue、做到哪裡>
- 待處理：<使用者已指示但尚未完成的事>
- 注意：<接手時需要留意的事>
```

- 只記錄做到一半的上下文，不重複記錄進度。沒有內容的項目省略。
- 已有交接留言時，編輯該留言覆寫，不新增。
- 接續並開始執行下一個動作後，刪除該交接留言。

## 7. 結案

- 完成：所有 sub-issue 關閉後，以 completed 關閉需求 issue。
- 中止：未完成的 sub-issue 與需求 issue 以 not planned 關閉，在需求 issue 留言中止原因。
- 不修正：bug issue 加上 `wontfix`，以 not planned 關閉，留言原因。
- 清理：issue 因 PR 合併而關閉後，不需確認，直接刪除對應的本機 worktree 與本機 branch；遠端 branch 不刪。

## 8. 子對話開發

「主對話」是使用者開始需求的對話；「子對話」是主對話另外建立的獨立雲端對話（`create_session`），會出現在使用者的對話清單。

### 使用時機與分工

- 使用時機：批次有 2 個以上 task 時，由主對話建立子對話開發，一個批次一個子對話。以下在目前的對話開發與修改，本節只適用「code review 與安全性檢查」與「批次順序」：只有 1 個 task 的批次、`/req` 簡易流程、`/bugfix`、沒有 `create_session` 的環境（例如本機 CLI）。
- 確認：要建立子對話的批次標示在 issue 確認清單，隨清單一起確認。該批的開發與檢查子對話之後直接建立，不再詢問；code review 與安全性檢查子對話在使用者要求時才建立，修正子對話等使用者指示要處理的 issue 或直接要求修改後才建立。
- 由子對話開發的批次，開發、檢查、修正都由子對話處理；使用者要求 code review 或安全性檢查時，也由子對話處理：

  | 對話 | 負責 | 不做 |
  |---|---|---|
  | 主對話 | 建立子對話、追蹤進度、向使用者回報、轉達使用者的決定 | 不修改程式，也不代替子對話建立檢查、code review 與安全性檢查的 issue |
  | 開發子對話 | 該批的實作、驗證與批次 PR | 不處理檢查與 code review 建立的 issue |
  | 檢查子對話 | 實際操作畫面，找出問題並建立 issue | 不修正 |
  | code review 子對話（使用者要求時） | 執行 `/batch-code-review`，審查程式差異並建立 issue | 不修正、不操作畫面 |
  | 安全性檢查子對話（使用者要求時） | 執行 `/security-audit`，審查整個程式碼庫並建立 issue | 不修正 |
  | 修正子對話 | 修正使用者指示要處理的 issue，以及批次 PR 開好後使用者直接要求的修改 | 不處理使用者沒有指示的 issue |

- 使用者在主對話直接要求修改畫面細節時（§3），主對話不自己改：批次 PR 開好前轉給開發子對話，開好後交給修正子對話。
- 指示：主對話建立子對話時寫明授權範圍、要先讀的 issue 與規則、完成條件；開發與修正子對話另外寫明起點 branch 與可沿用的共用元件，檢查與 code review 子對話另外寫明 PR 編號。
- 拆分：開發子對話判斷一個對話做不完時，先說明原因，再建立子對話分擔 task，不用等使用者回覆。
- 同一個 branch 一次只由一個對話修改，開發與修正子對話都適用：前一個對話 push 並回報完成後，才交給下一個。
- 提問：開發或修正子對話需要使用者決定時，建立討論 issue（§4）並通知主對話；使用者在主對話回覆，主對話把結論寫進 issue 後通知該子對話繼續。
- 回報：子對話完成後通知主對話，由主對話向使用者回報。

### 每個批次的流程

1. 開發子對話完成該批的 task，開批次 PR，通知主對話。
2. 主對話建立該批的檢查子對話；依下方「批次順序」可以開始下一批時，也同時建立下一批的開發子對話。
3. 檢查子對話建立 issue，把 issue 清單與摘要傳給主對話後等待指示。
4. 主對話向使用者列出檢查子對話建立的 issue。使用者指示要處理哪些後，主對話建立修正子對話；沒有指示的 issue 保持開啟。
5. 修正子對話在該批的 branch 修正、驗證、commit 並 push，在批次 PR 內文為每個修正的 issue 加上一行 `Closes #<編號>`，在 issue 加上 `needs-confirmation`，再通知主對話。使用者的指示包含這些動作，不再逐項確認。該批的 PR 已合併時，改從 `main` 建立新的 branch 與 PR（§5）。
6. 主對話通知後續批次目前負責修改 branch 的子對話，把修正合併進自己的 branch；多個批次時依批次順序逐批合併。
7. 使用者核對修正後，主對話移除 `needs-confirmation` 並勾選該 issue 的勾選框。

### 檢查

- 檢查子對話在桌面與手機尺寸實際操作該批的畫面，逐項對照原型、issue 的驗收條件、討論 issue 的結論，找出做錯、bug、少做，以及沒有確認就自己決定的項目。
- 檢查子對話不審查程式寫法；那是 code review 的工作，使用者要求時才執行。

### 檢查與 code review 建立的 issue

- 建立前先搜尋有沒有重複的 issue，已經有的不重複建立。建立時不另外確認，也不讓開發停下。
- 類型：

  | 找到的問題 | issue |
  |---|---|
  | 做錯、bug、少做 | bug issue，內文依 `/bugfix` 的 `issue-body.md` |
  | 程式結構的改進 | `enhancement`＋`scope:*`，內文用 task issue 格式 |
  | 安全問題 | 標題、內文與 label 依 `/security-audit` 的「記錄流程」 |
  | 沒有確認就自己決定的項目、其他需要使用者決定的事 | 討論 issue |

- bug、`enhancement` 與安全問題 issue 的內文寫上「相關需求：#<編號>」與「來源：PR #<編號> 的檢查」（或「code review」），不掛成 sub-issue，避免 `/req` 在使用者指示前自動執行。
- 討論 issue 掛在需求 issue 下，「影響」第一行寫「來源：PR #<編號> 的檢查，不暫停開發」（或「code review」）。使用者決定後，主對話把結論寫進 issue；結論需要修改程式時，由修正子對話處理，修改完才關閉。
- bug issue 由修正子對話處理時，B2～B5 一次做完，不逐步停下；修正會改變功能規格，或有多種做法且使用者看得到差別時，先依「提問」處理。勾選框仍等使用者核對後才勾選。
- 安全問題同樣由找到的子對話直接建立 issue，不用先經主對話或使用者確認；secrets 只寫位置與類型，不寫原文。

### code review 與安全性檢查

- 使用者要求時才執行，主對話不主動建立這兩種子對話。例：第三批的 PR 開好後，主對話只建立檢查子對話；使用者說「第三批做 code review」時，才建立 code review 子對話。
- 使用者要求後，由主對話建立子對話執行，只審查、不修正：
  - code review：執行 `/batch-code-review`，審查使用者指定的批次 PR。
  - 安全性檢查：執行 `/security-audit`，審查整個程式碼庫。使用者沒有說要審查哪個 branch 時，主對話先詢問。
- 審查完成後，子對話自己建立 issue，不用先確認，再把 issue 清單與摘要傳給主對話，由主對話向使用者回報；安全性檢查另外附上報告。
- 安全性檢查的報告檔在使用者確認後才寫入，由主對話通知該子對話執行。
- 使用者指示要處理的 issue 由修正子對話修正，依「每個批次的流程」第 5～7 步處理；`main` 原本就有的問題依 §5 另開 branch 與 PR。
- 沒有 `create_session` 的環境，在目前的對話執行。

### 批次順序

- 批次依序開發，平常等前一批的 PR 合併後才開始下一批。使用者指定「全部批次完成後才合併」時：
  - 前一批的 PR 開好後，不用等檢查結果，從前一批的 branch 建立下一批的 branch，PR 的 base 也是前一批的 branch。例：從 `claude/milestone-89-style-and-tags` 建立第三批的 branch。
  - 全部完成後依批次順序合併；每合併一批，就把下一批的 base 改成 `main`。
- 子對話開發的批次，該批的檢查完成，而且使用者指示要處理的 issue 都修正完，才合併到 `main`。沒有執行 code review 或安全性檢查，不影響合併。
- 任何對話都不自行合併 PR。
