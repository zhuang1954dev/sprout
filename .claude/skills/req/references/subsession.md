# Sub-sessions and reviews

"Main session": where the user discusses the requirement; it decides what to do. "Sub-session": a separate cloud session it creates (`create_session`), which finishes one batch or one review; it appears in the user's conversation list. They hand over through the issue and don't repeat its content to each other.

## When to use a sub-session

| Work | Where |
|---|---|
| Discussing a requirement, confirming the list | main session |
| Requirement with one batch, `/bugfix` | main session |
| Requirement with several batches | one sub-session per batch, created automatically |
| Review (only when the user asks) | one sub-session per review |
| Fixing what the user's check or a review found | the sub-session that developed the batch; the main session if it developed it, or if that sub-session is gone |

- Create any other sub-session only when the user asks.
- Without `create_session` (e.g. local CLI), the user opens a new conversation and types `/req` for each batch.

## Flow with several batches

1. The main session creates the issue after the user confirms the list, and the first batch's sub-session only after the user separately agrees to execute.
2. The sub-session does the batch, opens the PR, reports to the user in its own conversation and sends the main session one notice.
3. The user checks and asks for changes in the sub-session, without going through the main session. If the user does so in the main session, it passes the user's words on.
4. Once the user has merged and confirmed, the sub-session updates the issue and notifies the main session.
5. The main session creates the next batch's sub-session, until all are done.

- With 「全部批次完成後才合併」, create the next batch's sub-session as soon as the previous PR is open, starting from its branch.
- Only one session changes a branch at a time: hand over only after the previous one has pushed and reported.
- Decision needed: the sub-session adds it to 「待決定」 in the issue, asks the user in its own conversation and notifies the main session, then does unaffected tasks meanwhile. If the user answers in the main session, pass the answer on.
- No session ever merges a PR itself.

## Report formats

Full reports are written only in the sub-session and the PR; the main session gives the result, what the user must do and links. Omit lines without content, but always state what is unverified.

Main → sub-session (first message; don't copy what the issue says; the main session's ID comes from `get_session`):

```markdown
需求：<issue 連結>，第 <n> 批
起點 branch：<branch>
做到：完成該批、開 PR，依使用者核對結果修正，確認後更新 issue
先讀：issue 全文、`.claude/skills/req/SKILL.md` 的 Step 7、`.claude/skills/req/references/` 的 `issue-workflow.md` 與 `subsession.md`
主對話：<session ID>
```

For a review: the first line is 「審查：<檢查／code review／安全性檢查>，<PR 連結>」, 「做到」 is 「建立審查 issue，不修正」, and 「先讀」 names the review's skill (檢查: `subsession.md` "Reviews" and the requirement issue).

Sub-session → main (`send_message`), only in these four cases, no progress updates:

```markdown
[完成] 第 <n> 批，PR：<連結>。未驗證：<項目，沒有寫「無」>
[待決定] <問題一句話>。影響：<哪些 task 暫停>
[失敗] <卡在哪裡>。已試過：<做法>。需要：<要使用者做的事>
[結案] 第 <n> 批已合併並核對，issue 已更新
```

A finished review: 「[完成] <審查種類>，issue：<連結>（嚴重 N／高 N／中 N／低 N）。未審查：<項目，沒有寫「無」>」.

Main → user, two lines: what happened, then what the user should do:

```markdown
第 1 批「標籤篩選」已完成，PR [#<編號>](<連結>) 等你核對；手機實機未驗證。
請到[子對話](<連結>)核對，要修改也直接在那裡說。
```

When all batches are done, list each batch's PR and whatever is still unverified.

Sub-session → user, in full:

```markdown
**主題：第 1 批「標籤篩選」完成**

**結論**：成功，PR [#<編號>](<連結>) 已開。

**重點**
- 搜尋列右側新增「標籤」選單，可以複選。

**未驗證**：手機實機操作。

**請核對**
1. 在手機打開「標籤」選單，確認沒有遮住搜尋結果。

**待辦**：核對沒問題後，請合併 PR 並回覆「確認」。
```

For a decision, use `**要決定的事**` and say which tasks continue meanwhile.

## Reviews

Three kinds, all only when the user asks. E.g. when the third batch's PR opens, only report it; run 檢查 when the user says 「檢查第三批」.

| Review | Scope | How |
|---|---|---|
| 檢查 | one batch PR | operate the real UI at desktop and mobile sizes, compare item by item with the prototype, 「驗收」 and 「決定」 in the issue; find wrong work, bugs, omissions and things decided without confirmation; don't review code style |
| code review | one batch PR | run `/batch-code-review` on the diff; don't operate the UI |
| 安全性檢查 | whole codebase | run `/security-audit` |

- Each review uses a new sub-session, so it isn't influenced by the development conversation; several may run at the same time.
- If the user didn't say which PR or branch and the conversation doesn't settle it, ask first.
- Review only, no fixing. When done, create the review issue without confirmation, then report to the user in the sub-session and notify the main session.
- The 安全性檢查 report file is written only after the user confirms in the sub-session.

### Review issue

One review = one issue holding every problem found; no issue if nothing was found. Search open and closed issues first and link existing ones instead of repeating them.

- Title: 「PR #<編號> 檢查結果」 or 「PR #<編號> code review 結果」; security audits: see "Recording" in `/security-audit`.
- Labels: `bug` if any item is a bug or security problem, otherwise `enhancement`; plus `scope:*`.

```markdown
來源：PR #<編號> 的檢查
相關需求：#<編號>

## 問題

- [ ] 1. [高] <標題>
  - 位置：<檔案:行號，或畫面與操作>
  - 發生條件：<具體操作或輸入>
  - 影響：<會發生什麼事；應該是什麼結果>
- [ ] 2. [低] <標題>：<位置>，<一句說明>

## 待決定

- 3. <沒有確認就自己決定的項目，或其他需要使用者決定的事>（沒有則省略此段）
```

- 嚴重, 高 and 中 items are written in full; 低 items need only location and one sentence.
- Mask secrets: location and type only, never the value.

### Handling the results

1. The user names the items to fix; others stay unticked. Decisions are asked one topic at a time and written into the review issue.
2. Fix in the session given by "When to use a sub-session", on the batch branch, or on a new branch from `main` if the PR is merged or the problem was already in `main`. Reproduce bugs with a failing test when possible. If a fix changes a feature spec, or approaches differ visibly to the user, ask first.
3. Verify, commit and push, tick the fixed items, add `needs-confirmation`, and add `Refs #<number>` to the PR body (`Closes` if nothing is left). The user's instruction covers all of this.
4. After the user checks, remove `needs-confirmation`. Close the issue once every item is fixed or the user decided not to handle it (note the reason after the item).

- Merge the batch only after every item the user named is fixed. Not having run a review doesn't block merging. If later batches already branched off, merge the fix into them in order.
