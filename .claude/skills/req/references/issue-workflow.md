# Issue workflow

Tasks and bugs are tracked in GitHub Issues (repo = git remote of the current directory). Project settings (scope labels etc.) are in `## Issue 設定` of the project `CLAUDE.md`. `/req`, `/bugfix` and manual development all follow this file. Issue titles and bodies are Traditional Chinese.

## 1. Issue types and bodies

| Type | Purpose | Labels |
|---|---|---|
| Requirement issue | one requirement, including its tasks and decisions | `enhancement` or `documentation` + `scope:*` |
| Bug issue | one bug, format in `/bugfix`'s `issue-body.md` | `bug` + `scope:*` |
| Review issue | the results of one review, format in `subsession.md` | see `subsession.md` |

- The title says what to do. No sub-issues and no milestones: tasks are checkboxes in the requirement issue.
- The body must be complete enough for a new conversation to continue from it alone.

Requirement issue body:

```markdown
## 需求

<一句話需求描述>

## 規格變更

- [<功能>.md](<連結>)
  - 新增：<條目>
  - 修改：<原條目> → <新條目>
  - 移除：<條目>

## 決定

- <議題>：<決定>。理由：<理由>（沒選的選項之後可能再被提出時，補一句為什麼不選）

## 待決定

- <要決定的事，附一個具體例子>（沒有則省略此段）

## 第一批：<目標>

- [ ] <task>（需確認）
  - 驗收：<可驗證的結果>
- [ ] <task>
  - 驗收：<可驗證的結果>

## 本次不包含

- <這次不做、之後可能做的事>（沒有則省略此段）
```

- 「規格變更」 lists the differences to the feature specs (`docs/specs/<功能>.md`). The spec itself is updated in the same commit as the code; format in `/req`'s `spec.md`.
- `### UI 驗收條件` in the project `CLAUDE.md` and matching `docs/prototype/` (if it exists) apply to every UI task; don't copy them into each task. Name the prototype page in 「驗收」.
- Older issues with task or discussion sub-issues and milestones are not converted: finish them using their sub-issues as the task list, and close those as they are done.

## 2. Labels

- Type: before creating an issue, read the repo's labels and pick the one whose description fits best.
- Scope: `scope:*` from `## Issue 設定`, by the directories changed; several allowed.
- `needs-confirmation`: finished output is waiting for the user's review.
- `wontfix`: decided not to handle.
- `watching`: partly fixed, watching for recurrence. `/req` and `/bugfix` only list the numbers at the start; don't check completion, don't ask to run it, and don't count it as in progress. Handle it only after the user removes the label or names the number.
- `on-hold`: paused. Don't discuss, change, run or mention it until the user removes the label or names the number.
- If no existing label fits the nature of an issue, propose a new one before creating the issue (name, purpose, which issues) and create it only once confirmed; never fall back to the closest label.

## 3. Progress and confirmation

- A ticked task means it is done, not that the user confirmed it. Tick all finished tasks of a batch in one edit when its PR is opened. If interrupted mid-batch, find finished tasks from the commit subjects on the branch.
- If the batch has 需確認 tasks, add `needs-confirmation` when opening the PR; remove it after the user confirms.
- Problem found in review: untick the task, reopen the issue if closed, and fix it there.
- If tasks need splitting, adjusting or adding during execution, propose it first and change the issue only once confirmed.
- When the user raises something new during execution, first say which kind it is and wait for their decision:
  - New feature (e.g. a new button or window), or a change to existing entries of the requirement issue: recommend `/req`.
  - Fixing a problem the current batch introduced, or adjusting visual details of the current task (e.g. column width, colour): change it on the batch branch. If the project has `docs/prototype/`, the same commit also updates the prototype.
  - E.g. 「明細在獨立視窗開啟」 is a new feature: say so and recommend `/req`; 「左側欄位加寬」 is a visual detail: change it on the batch branch without `/req`.

## 4. Discussion

- A topic is something the user must decide that changes features, screens, data or scope. Technical approaches are not topics (Claude decides).
- Find all topics first, then discuss in the current conversation, one topic at a time; related questions of the same topic go together.
- When there are topics, create the requirement issue first with all of them under 「待決定」, so nothing is lost if the conversation ends. After each topic is settled, move it to 「決定」 with the reason and update affected sections. For a bug, record them in the bug issue the same way.
- While 「待決定」 has items, don't execute, except tasks the user says can go first (only those).
- New topic during execution: add it to 「待決定」, ask, and meanwhile do only unaffected tasks.
- E.g. a requirement has two topics, 「IDENTITY 數值不同時怎麼處理」 and 「sequence 的執行順序」: list both, settle the first, then ask the second. If the user says 「第 1 個 task 可以先做」, run only that one.

## 5. Development flow

- Develop and fix in the current conversation. Create sub-sessions only as described in `subsession.md`.
- Requirement: one batch = one branch = one PR. The last batch's PR starts with `Closes #<number>`, earlier ones with `Refs #<number>`.
- Bug: one bug issue = one branch = one PR with `Closes #<number>`. A problem introduced by a batch whose branch isn't merged yet is fixed on that branch without a bug issue.
- Branch names: `claude/issue-<number>-<english-topic>`; with several batches `claude/issue-<number>-batch-<n>-<english-topic>`.
- Commit subjects end with `(#<number>)`, 72 characters at most in total, and name the task clearly enough to tell which one it is.
- Batches run in order, normally starting the next only after the previous PR is merged. When the user says 「全部批次完成後才合併」, branch each batch from the previous batch's branch and use that branch as the PR base; when all are done the user merges in order, and after each merge change the next PR's base to `main`.
- With several batches, use one conversation per batch: after the issue is created and after each batch is closed, ask the user to open a new conversation and type `/req`. With a single batch, continue in the same conversation.
- Use REST only (`gh api`), no other `gh` subcommands and no GraphQL, so it works in every environment.
- Never push to `main` or force push. If a push is rejected, fetch and merge the remote commits; don't rebase.
- `.claude/hooks/guard-github.mjs` enforces the two rules above.
- Don't open a PR unless the user explicitly asks; confirming a `/req` list or a `/bugfix` plan includes opening its PR.
- After opening a PR, if `subscribe_pr_activity` exists, subscribe at once without asking; otherwise skip. Events are still handled by these rules (confirm before pushing, never merge). Unsubscribe once the PR is merged or closed.
- If commits pushed after opening the PR make its body outdated, include the PR body update in the push to-do; 「確認」 does both.
- The user manages the Project board on GitHub; Claude doesn't touch it. Auto-add puts issues on it.

PR body (`Closes` or `Refs` on the first line):

```markdown
Closes #<編號>

## 改了什麼
- <使用者看得到的改變>

## 為什麼
- <原因；issue 已寫明時只寫一句>

## 驗證
- <測試、建置、實際操作的結果；沒驗證的寫「未驗證」和原因>

## 請核對
- <操作什麼、預期看到什麼>

## 已知限制
- <沒有則省略此段>
```

## 6. Handover

When the user types 「交接」, comment on the requirement or bug issue:

```markdown
### 交接備註（YYYY-MM-DD）

- 進行中：<目前做到哪個 task、哪裡>
- 待處理：<使用者已指示但尚未完成的事>
- 注意：<接手時需要留意的事>
```

- Record only half-finished context, not progress. Omit empty items.
- If a handover comment exists, edit and overwrite it instead of adding one.
- Delete it once the next action has started after resuming.

## 7. Closing

- Done: the last PR's merge closes the issue. If all tasks are ticked and confirmed but it is still open, close it as completed.
- Aborted: close as not planned, remove `needs-confirmation`, and comment the reason.
- Won't fix: add `wontfix` to the bug issue, close as not planned, comment the reason.
- Cleanup: once a merged PR closes the issue, delete its local worktree and local branch without asking; keep the remote branch.
