# Issue workflow

Tasks and bugs are all tracked in GitHub Issues (repo = git remote of the current directory). Project settings (scope labels etc.) are in `## Issue 設定` of the project `CLAUDE.md`. `/req`, `/bugfix` and manual development all follow this file. Issue titles and bodies are Traditional Chinese.

## 1. Issue types and bodies

| Type | Purpose | Labels |
|---|---|---|
| Requirement issue | one requirement, the parent | `enhancement` + `scope:*` |
| Task issue | one piece of a requirement, a sub-issue of it | `enhancement` or `documentation` + `scope:*` |
| Bug issue | one bug, format in `/bugfix` | `bug` + `scope:*` |
| Discussion issue | one topic to decide, a sub-issue of a requirement or bug issue; rules in §4 | `question` + `scope:*` |

- The title says what to do, without Tn numbering; the issue number is the only identifier.

Requirement issue body:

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

- 「規格變更」 lists this requirement's differences to the feature specs (`docs/specs/<功能>.md`). The spec itself is updated in the same commit as the code; format in `/req`'s `spec.md`.

Task issue body:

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

Discussion issue, titled 「討論：<議題>」, body:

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

- Type: before creating an issue, read the repo's labels and pick the one whose description fits best.
- Scope: `scope:*` from `## Issue 設定`, by the directories changed; several allowed.
- `needs-confirmation`: the output needs the user's review.
- `wontfix`: decided not to handle.
- `watching`: partly fixed, watching for recurrence. `/req` and `/bugfix` only list the numbers at the start; don't check completion, don't ask to run it, and don't count it as in progress. Handle it only after the user removes the label or names the number.
- `on-hold`: paused. Don't discuss, change, run or mention it until the user removes the label or names the number.
- If no existing label fits the nature of an issue, propose a new one before creating the issue (name, purpose, which issues) and create it only once confirmed; never fall back to the closest label. E.g. a new kind of issue with no matching label: propose one rather than using `enhancement`.

## 3. Progress and confirmation

- Open = not done; closed as completed = done.
- Requirement progress is its completed task issues; discussion issues (sub-issues labelled `question`) don't count.
- Tick checkboxes only after the user confirms.
- Add `needs-confirmation` to issues the user must review; remove it after they confirm.
- Problem found in review: reopen the issue and fix it there.
- If an issue needs splitting, adjusting or adding during execution, propose it first and change it only once confirmed.
- When the user raises something new during execution, first say which kind it is and wait for their decision:
  - New feature (e.g. a new button or window), or a change to existing entries of the requirement issue: recommend `/req`.
  - Fixing a problem the current batch introduced, or adjusting visual details of the current task (e.g. column width, colour): change it on the batch branch (by the sub-session if one develops the batch, see `subsession.md`). If the project has `docs/prototype/`, the same commit also updates the prototype.
  - E.g. during #19, 「明細在獨立視窗開啟」 is a new feature: say so and recommend `/req`; 「左側欄位加寬」 is a visual detail: change it on the batch branch without `/req`.

## 4. Discussion

- When there are topics to discuss, first create a discussion issue for every one found so far, then start discussing. One issue per topic; no confirmation before creating, list numbers and titles afterwards.
- A topic is something the user must decide that changes features, screens, data or scope. Not topics: technical approaches (Claude decides) and fixed confirmations in the flow (e.g. confirming the issue list or a push).
- Discuss one issue at a time. Once decided, write the conclusion in its 「結論」, update affected issue bodies, close it as completed, then go to the next.
- If the requirement has a discussion sub-session, discuss there; otherwise in the current conversation (`subsession.md` "Discussion sub-session").
- While a requirement or bug has open discussion issues, don't execute: no tasks for a requirement, no next step for a bug. Exceptions: tasks or steps the user says can go first (only those), and discussion issues created by reviews (`subsession.md`), which don't pause development.
- New topic during execution: create the discussion issue, pause the following tasks or steps, and continue after it is settled. Sub-sessions may do unaffected tasks meanwhile (`subsession.md`).
- E.g. requirement #105 has two topics, 「IDENTITY 數值不同時怎麼處理」 and 「sequence 的執行順序」: create both discussion issues and run the first task only after both close; if the user says 「#106 可以先做」, run only #106.

## 5. Development flow

- Requirement: one batch (milestone) = one branch = one PR; the PR body has one `Closes #<number>` line per task, so merging closes them.
- Bug: one bug issue = one branch = one PR with `Closes #<number>`. A problem introduced by a batch whose branch isn't merged yet is fixed on that branch without a bug issue; problems found by reviews are the exception: create issues per `subsession.md`, still fixing on the batch branch.
- Branch names: `claude/milestone-<number>-<english-topic>` for a requirement batch, `claude/issue-<number>-<english-topic>` for a bug or single issue. One session may switch between branches, each with its own PR.
- Commit subjects end with `(#<number>)`, 72 characters at most in total.
- Requirements are always split into milestones named `<需求標題>：<批次目標>`; splitting rules in `/req`'s `issue-plan.md`. Exception: a `/req` simple-flow requirement has one issue, handled as a single issue.
- Use REST only (`gh api`), no other `gh` subcommands and no GraphQL, so it works in every environment.
- Never push to `main` or force push. If a push is rejected, fetch and merge the remote commits; don't rebase.
- `.claude/hooks/guard-github.mjs` enforces the two rules above.
- Don't open a PR unless the user explicitly asks.
- After opening a PR, if `subscribe_pr_activity` exists, subscribe at once without asking; otherwise skip. Events are still handled by these rules (confirm before pushing, never merge). Unsubscribe once the PR is merged or closed.
- If commits pushed after opening the PR make its body outdated, include the PR body update in the push to-do; 「確認」 does both.
- The user manages the Project board on GitHub; Claude doesn't touch it. Auto-add puts issues on it.
- Adding a sub-issue: `gh api -X POST repos/{owner}/{repo}/issues/<requirement number>/sub_issues -F sub_issue_id=<task id>` (`gh` fills `{owner}/{repo}` from the git remote; the id is the issue's `.id`, not its number).

## 6. Handover

When the user types 「交接」, comment on the requirement or bug issue:

```markdown
### 交接備註（YYYY-MM-DD）

- 進行中：<目前在哪個 issue、做到哪裡>
- 待處理：<使用者已指示但尚未完成的事>
- 注意：<接手時需要留意的事>
```

- Record only half-finished context, not progress. Omit empty items.
- If a handover comment exists, edit and overwrite it instead of adding one.
- Delete it once the next action has started after resuming.

## 7. Closing

- Done: when all sub-issues are closed, close the requirement issue as completed.
- Aborted: close unfinished sub-issues and the requirement issue as not planned, and comment the reason on the requirement issue.
- Won't fix: add `wontfix` to the bug issue, close as not planned, comment the reason.
- Cleanup: once a merged PR closes the issue, delete its local worktree and local branch without asking; keep the remote branch.
