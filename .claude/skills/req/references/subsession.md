# Sub-sessions and reviews

"Main session": the conversation the user is working in. "Sub-session": a separate cloud session it creates (`create_session`); it appears in the user's conversation list.

## Sub-sessions

- Every sub-session reloads the rules, issues and code, so by default develop, fix and discuss in the current conversation. Create one only when the user asks for it, or for a review the user asked for.
- When creating one, state the authorised scope, issues and rules to read first, starting branch or PR, and completion criteria.
- Only one session changes a branch at a time: hand over only after the previous one has pushed and reported completion.
- When a sub-session needs a decision, it notifies the main session instead of asking the user, and does unaffected parts meanwhile. The main session asks the user, writes the conclusion in the issue and tells the sub-session to continue.
- When done, it notifies the main session, which reports to the user.
- No session ever merges a PR itself.

## Reviews

Three kinds, all only when the user asks. E.g. when the third batch's PR opens, only report it; run 檢查 when the user says 「檢查第三批」.

| Review | Scope | How |
|---|---|---|
| 檢查 | one batch PR | operate the real UI at desktop and mobile sizes, compare item by item with the prototype, 「驗收」 and 「決定」 in the issue; find wrong work, bugs, omissions and things decided without confirmation; don't review code style |
| code review | one batch PR | run `/batch-code-review` on the diff; don't operate the UI |
| 安全性檢查 | whole codebase | run `/security-audit` |

- Each review uses a new sub-session, so it isn't influenced by the development conversation; several may run at the same time. Without `create_session`, run it in the current conversation.
- If the user didn't say which PR or branch and the conversation doesn't settle it, ask first.
- Review only, no fixing. When done, create the review issue without confirmation, then send its link and a summary to the main session.
- 安全性檢查 also sends the report; the report file is written only after the user confirms, on the main session's notice.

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
2. Fix in the current conversation on the batch branch, or on a new branch from `main` if the PR is merged or the problem was already in `main`. Reproduce bugs with a failing test when possible. If a fix changes a feature spec, or approaches differ visibly to the user, ask first.
3. Verify, commit and push, tick the fixed items, add `needs-confirmation`, and add `Refs #<number>` to the PR body (`Closes` if nothing is left). The user's instruction covers all of this.
4. After the user checks, remove `needs-confirmation`. Close the issue once every item is fixed or the user decided not to handle it (note the reason after the item).

- Merge the batch only after every item the user named is fixed. Not having run a review doesn't block merging. If later batches already branched off, merge the fix into them in order.
