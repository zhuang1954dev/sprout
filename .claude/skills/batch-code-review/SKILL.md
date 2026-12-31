---
name: batch-code-review
description: 對一個批次 PR 的程式差異做 code review，找出 bug、重複程式、分層與規範問題，驗證後建立 issue 等待使用者指示。只審查、不修改程式。只在使用者要求對批次 PR 做 code review 時使用，不主動執行。
argument-hint: <PR 編號>
---

# batch-code-review：批次 PR → 審查差異 → 建立 issue

輸入的 PR 編號：$ARGUMENTS

沒有 PR 編號時，詢問要審查哪一個 PR，不自行選擇；由子對話執行時，通知主對話，不直接問使用者。

「主對話」「子對話」的分工見 `.claude/skills/req/references/subsession.md`。使用者直接執行本 skill、沒有主對話時，下文「回報主對話」改為直接回報使用者。

## 任務範圍（硬性規則）

1. **只審查、不修**：不修改程式、不 commit、不 push，也不在 PR 留言。建立 issue 後等待使用者指示。
2. **只看這個 PR 的差異**：範圍是 PR 的 base 與 head 之間的差異。需要判斷影響時才讀周邊程式；差異以外的既有問題不列入。例：PR 修改了 A 函式，旁邊沒有修改的 B 函式有 bug，不列入；PR 的修改讓 B 函式出錯，要列入。
3. **驗證過才算問題**：每個問題都要有 `檔案:行號`、具體的發生條件與影響，並回頭讀程式或執行測試確認過。只是推測的不建立 issue，列在回報的「沒有審查到的項目」。
4. **不湊數**：沒有問題就直接說沒有。
5. **不操作畫面、不比對原型**：這是「檢查」的工作（`.claude/skills/req/references/subsession.md`「審查」）。
6. **自己建立 issue**：找到的問題（含安全問題）都由執行本 skill 的對話建立 issue，不用先經主對話或使用者確認。
7. **Secrets 一律遮蔽**：issue 與回報中只寫位置與類型，不寫原文。

## 第一步：取得差異（唯讀）

1. 讀取 PR 的 base、head、內文與對應的 issue：

   ```bash
   gh api repos/{owner}/{repo}/pulls/<PR 編號> --jq '{base: .base.ref, head: .head.ref, sha: .head.sha, body: .body}'
   ```

2. 取得兩個 branch，列出差異。base 不一定是 `main`，可能是前一批的 branch：

   ```bash
   git fetch origin <base> <head>
   git diff --stat origin/<base>...origin/<head>
   git diff origin/<base>...origin/<head>
   ```

3. 需要讀周邊程式或執行測試時，以 `git checkout --detach origin/<head>` 切到 PR 的版本。
4. 讀取 `CLAUDE.md`、`.claude/rules/`、需求 issue 與它的討論結論。討論中已決定的做法不列為問題。

## 第二步：逐項審查

| 項目 | 查什麼 |
|---|---|
| bug 與邊界情況 | 空值、空清單、重複操作、執行順序、失敗時的處理、復原／重做後的狀態 |
| 重複與共用 | 同樣的邏輯寫了兩次；已有共用元件或函式卻另外寫一份 |
| 模組化、可維護、可重用 | 一個檔案或函式負責多件事、職責放錯位置、寫死只適用一處的條件（`CLAUDE.md`「核心原則」） |
| 分層與依賴方向 | 違反 `CLAUDE.md`「目錄結構」「開發規範」與模組規則的依賴。例：元件直接呼叫 IndexedDB、`src/core/` 依賴 React |
| 專案規範 | 其他違反 `CLAUDE.md` 或 `.claude/rules/` 的地方。例：顏色寫死、新功能沒有登記快捷鍵 |
| 測試 | 沒有測試涵蓋的重要行為，寫出缺少的情況 |
| 安全風險 | 差異中明顯的風險。例：外部輸入未經處理就放進 `innerHTML`。整個程式碼庫的審查由 `/security-audit` 負責 |

## 第三步：驗證

逐一回頭確認每個疑似問題：

1. 從輸入到錯誤結果，實際讀過經過的每一段程式；可以用測試重現時，在本機暫時寫測試執行，確認後刪除，不 commit。
2. 確認問題由這個 PR 的差異造成，或就在差異之中。
3. 確認不是既有規則、功能規格或討論結論要求的做法。

不成立的刪除；無法確認的列入「沒有審查到的項目」，寫明原因。

依影響分級，回報時依此排序（安全問題依 `/security-audit` 的等級，「嚴重」排在最前面）：

- **高**：資料遺失或損毀、功能無法使用
- **中**：特定條件下結果錯誤，或違反分層與專案規範
- **低**：不影響目前的結果，但會增加之後修改的成本

## 第四步：建立 issue

- 先搜尋開啟中與已關閉的 issue，已經有相同問題的不重複建立，在回報中附上既有的 issue。
- 一個問題一個 issue；同一個原因造成的多處問題合併成一個，列出所有位置。
- 類型、內文、來源標示與掛載方式依 `.claude/skills/req/references/subsession.md`「審查」的「建立 issue」：

  | 問題 | issue |
  |---|---|
  | bug | bug issue（`bug`＋`scope:*`），內文依 `.claude/skills/bugfix/templates/issue-body.md` |
  | 程式結構、規範、缺少測試 | `enhancement`＋`scope:*`，內文用 task issue 格式 |
  | 安全問題 | 標題、內文與 label 依 `.claude/skills/security-audit/SKILL.md`「記錄流程」，等級依該 skill 的「分級標準」 |
  | 需要使用者決定 | 討論 issue |

- bug issue 在「現象」、`enhancement` issue 在「內容」、討論 issue 在「問題」寫明嚴重程度、`檔案:行號`、發生條件與影響。
- 建立時不另外確認，不加 `needs-confirmation`。

## 第五步：回報主對話

```markdown
**主題：PR [#<編號>](<連結>) 的 code review**

**結論**：找到 N 個問題（嚴重 N／高 N／中 N／低 N，沒有的等級省略）；沒有問題時寫「沒有找到問題」。

**issue（依嚴重程度排序）**
1. [高] [#<編號>](<連結>) <標題>：<一句話說明影響>

**審查過而沒有問題的範圍**
- <審查項目或檔案>

**沒有審查到的項目**
- <項目>：<原因>
```

- 沒有內容的段落省略，「沒有審查到的項目」除外：沒有時寫「無」。
- 回報後等待指示。使用者指示要處理的 issue 由修正子對話修正，不在本對話修正。
