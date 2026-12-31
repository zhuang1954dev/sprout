---
name: req
description: 'Requirement workflow: sort a requirement into rules (CLAUDE.md / rules), ADRs and feature spec changes, split it into GitHub Issues (requirement issue + task sub-issues), execute them one by one and close the requirement issue. Without arguments, resumes the open requirement issue.'
argument-hint: '[需求描述]（不帶參數＝接續進度）'
disable-model-invocation: true
---

# req: requirement → rules → spec changes → issues → execution

**Don't start implementing** when a requirement arrives. Follow the steps below; at 🛑 stop and wait for the user's reply. If the requirement has a discussion sub-session, it asks every 🛑 question and the main session continues after receiving the conclusion (`.claude/skills/req/references/subsession.md` "Discussion sub-session"); if the user replies directly in the main session, follow that.

User input: $ARGUMENTS

Templates are in `${CLAUDE_SKILL_DIR}/templates/`; read each only at its step:

| Template | Purpose |
|---|---|
| `spec.md` | feature spec format and rules (steps 5, 7) |
| `adr.md` | ADR format, triggers and replacement rules (steps 4, 7) |
| `issue-plan.md` | issue splitting rules and confirmation list (step 6) |
| `progress-summary.md` | progress summary when resuming (step 1) |
| `module-settings.md` | asking for req settings, moving module rules (step 4) |
| `readme.md` | README.md structure (steps 6, 7) |

**Core principle**: issue open/closed state and the `needs-confirmation` label are the only record of progress; resume from them in a new conversation. Issue format, labels, development flow, handover and closing all follow `.claude/skills/req/references/issue-workflow.md` ("`issue-workflow.md`" below; "`subsession.md`" is in the same folder).

## Step 1: Determine the state

First query open issues labelled `watching` (excluding PRs) and show one line of numbers only; don't check completion or ask to run them; show nothing if there are none:

```
watching: #<編號>、#<編號>
```

Then query open requirement issues (open, without `bug` or `watching`, `sub_issues_summary.total` above 0):

| Situation | Action |
|---|---|
| No argument, open requirement issue | Read `progress-summary.md`, show the summary. 🛑 After 「繼續」 or 「確認」, go to "Resume point" |
| No argument, none open | Ask 「請描述這次的需求」. 🛑 Then step 2 |
| Argument, open requirement issue | List the titles in progress and ask 「先完成舊的」 or 「追加新需求」. 🛑 Go to "Resume point" or step 2 |
| Argument, none open | Step 2 |

Resume point:

1. Open discussion issues → continue discussing (`issue-workflow.md` §4). Those created by reviews (`subsession.md`) are only listed and don't affect the resume point.
2. Nothing to discuss first and no task issues yet → step 4.
3. Task issues exist → step 7.

## Step 2: Understand the requirement

- Ask in this step only if you can't tell what the requirement is and can't go on to scan, **one question at a time**. 🛑 Leave other topics until after the scan and create them together as discussion issues.
- When clear enough, restate it in one or two sentences and go on.

## Step 3: Scan the project (read-only)

- Look at the root directory structure: language/framework, module layout, current state.
- Don't re-read the root `CLAUDE.md` and `.claude/rules/`, which are already loaded.
- List open issues by number, title and labels first; read only relevant bodies.
- `docs/specs/`, `docs/adr/`, `README.md` and related modules' `CLAUDE.md`: find the relevant files by keyword search and headings, and read only those files or sections, never the whole directory.
- List every topic to discuss (criteria in `issue-workflow.md` §4): for each item, consider the result when adding, changing, deleting, when two sides differ, by execution order and on failure, and find what the user must decide.
- Change nothing in this step.

## Simple flow check

After scanning, check all four:

1. Only 1 task can be split out.
2. No `adr.md` trigger is hit.
3. At most 1 feature spec is affected.
4. No topics to discuss.

- All met: propose 「建議走簡易流程」 with one sentence of reasoning for each point. 🛑 Once confirmed, use "Simple flow" and skip "Create discussion issues".
- Not met, or the user disagrees: go to "Create discussion issues" (full flow).

### Simple flow

1. Show the confirmation list. 🛑 Write rules and create the issue only once confirmed:

   ```
   簡易流程：<需求標題>
   規範增補：<存放位置>：<內容>（沒有則省略）
   規格變更：<功能>.md 新增／修改／移除的條目（沒有則省略）
   issue：<標題>｜<類型>｜<scope>｜需確認（不需確認則省略）

   輸入「確認」建立 issue，或告知需要調整的地方。
   ```

   - Rule classification and location as in step 4; spec change format as in step 5.
2. Create one issue: task issue body with a 「規格變更」 section after 「內容」 (same format as the requirement issue); no milestone, no sub-issue. Report 「issue #<編號> 已建立，輸入『開始』執行」. 🛑
3. After 「開始」: name the branch as a single issue (`issue-workflow.md` §5); execute, verify and commit as in items 1–5 of the per-task flow in step 7.
4. Open the PR with `Closes #<number>`; report what changed, verification results and what to check. 🛑 Wait for the user to merge and check the deployment.
5. Once confirmed, remove `needs-confirmation` and tick the acceptance criteria.

- A simple-flow issue has no sub-issues, so step 1 doesn't detect it as in progress; after an interruption the user resumes it by number.

## Create discussion issues

- No topics listed in step 3 → go straight to step 4.
- Otherwise:
  1. Create the requirement issue with only the 「需求」 section; 「規格變更」 says 「討論後補上」.
  2. Create one discussion issue per topic as sub-issues. Format in `issue-workflow.md` §1.
  3. List the numbers and titles of the requirement issue and all discussion issues.
     - 3+ discussion issues, or a discussion sub-session already exists: hand them to it (create it if missing), and report its link and how many decisions are waiting. 🛑
     - Fewer than 3 and no discussion sub-session, or no `create_session`: raise the first topic here and go one by one. 🛑
  4. Go to step 4 once all are closed.
- New topics found in steps 4–6 are handled the same way: create the discussion issue, settle it, continue. Create the requirement issue first if there isn't one.

## Step 4: Classify and handle rules

**First check the req settings** (when a root CLAUDE.md exists):

- No `## req 設定` → read `module-settings.md` and ask per "1. No setting". 🛑
- 模組規範 is 「啟用」 → read `module-settings.md` and run "2. Enabled: move check".

Then classify each thing this requirement brings:

| Kind | Test | Where |
|---|---|---|
| Long-term rule | to be followed when developing (how to write code) | table below |
| Feature spec | current product behaviour (what it does) | listed as spec change in step 5, written to `docs/specs/<feature>.md` in step 7 |
| Architecture decision | hits an `adr.md` trigger | ask in step 4, then `docs/adr/` |
| Scope of this requirement | valid only for this requirement (e.g. not now, maybe later) | requirement issue only |

Where long-term rules go:

| Rule | Location |
|---|---|
| Cross-module (tech choices, directory structure, shared conventions) | root `CLAUDE.md` |
| Single module | 模組規範 「啟用」: `<module dir>/CLAUDE.md` (create only when the module has its own rules)<br>「停用」: root `CLAUDE.md` |
| By file type across modules (e.g. all migrations, all controllers) | `.claude/rules/<topic>.md` with a `paths:` glob in the frontmatter |

`.claude/rules/` file format:

```markdown
---
paths:
  - "db/migrations/**"
---

# <topic>

- <rule>
```

**Architecture decisions (ADR)**

- Read `adr.md` and compare each trigger. If any is hit, list it and ask 「要不要寫 ADR」. 🛑 Never skip it on your own judgement.
- If the user wants one, follow the template; 「背景」「選項」「決定」 contain only what the user said or what has a source (`#number`), otherwise 「未記錄」. 🛑 Write to `docs/adr/` once confirmed.
- To overturn a decision, add a new ADR and change only the old one's 「狀態」 to 「已被 <編號> 取代」.

**Case A: no root CLAUDE.md**

Produce an outline (not full content) from the requirement and the project:

```
## 專案 CLAUDE.md 大綱

- 專案名稱：xxx
- 語言/框架：xxx
- 專案目標：xxx
- 特殊規範：
  - xxx
- 任務管理：GitHub Issues，規則見 .claude/skills/req/references/issue-workflow.md
- 專案專屬（不同步）：
  - ADR 觸發條件：xxx（沒有則省略）
  - UI 驗收條件：xxx（沒有 UI 則省略）
- req 設定：模組規範 <啟用/停用>（理由：xxx，判斷方式見 module-settings.md）

另需建立：
- <模組目錄>/CLAUDE.md：xxx（沒有則省略）
- .claude/rules/<主題>.md：xxx（沒有則省略）

確認大綱後輸入「確認」，或告知需要調整的地方。
```

🛑 Create files only once confirmed.

**Case B: root CLAUDE.md exists**

- New long-term rules: list 「建議增補內容」 grouped by location. 🛑 Write only once confirmed.
- Nothing to add: say 「規範無需更新」 and go on.

**Rules**

- Write only what is specific to the project; don't repeat the global CLAUDE.md or `.claude/rules/`.
- Project-specific adjustments to the global flow go in `## 專案專屬（不同步）` of the root CLAUDE.md, which applies to this project only and is never written back to `claude-config`:

  ```markdown
  ## 專案專屬（不同步）

  ### ADR 觸發條件

  - Data format change: types in `src/core/model.ts`

  ### UI 驗收條件

  - 桌面與手機皆可操作
  ```
- Keep the root CLAUDE.md within 200 lines; beyond that, propose moving content about only part of the code to a module CLAUDE.md or `.claude/rules/`.
- Make sure the root CLAUDE.md links to `.claude/skills/req/references/issue-workflow.md` as the rules for GitHub Issues; add the line if missing.
- Make sure `.claude/skills/req/references/issue-workflow.md` exists; propose creating it if not. 🛑
- Feature specs and requirement scope don't go in CLAUDE.md.
- With 模組規範 「停用」, don't create module CLAUDE.md files; leave existing ones alone.
- Write rules in English; UI text and message templates in Traditional Chinese.

## Step 5: Plan spec changes

- Read `spec.md` and find the affected feature specs; add a new spec if no feature matches.
- For what step 4 classified as feature spec, list added/changed/removed entries per spec (format: requirement issue body in `issue-workflow.md`); scope items go in 「本次不包含」.
- If the project has `docs/prototype/`, compare each screen-related entry with the matching prototype page; mark entries it doesn't draw 「原型沒有」 and ask whether to extend the prototype or drop the entry.
- 🛑 Go to step 6 once confirmed. Don't edit spec files here; step 6 writes the confirmed content into the requirement issue body. Every discussion conclusion must be reflected in the spec changes.

## Step 6: Create issues

- First confirm all discussion issues under the requirement are closed; otherwise go back to "Create discussion issues".
- Read `issue-plan.md` and split the requirement into tasks.
- If there is no root `README.md`, add a task 「依 readme.md 建立 README.md」 (`documentation`, 需確認).
- **Show the issue list for confirmation first.** 🛑 Create only once confirmed.
- Order: requirement issue (update the body if it already exists) → one milestone per batch → task issues (in their milestone) → add them as sub-issues.
- Write dependencies as `#<number>` in the task's 「依賴」 section (numbers exist only after creation, so create in order and fill in).

Then report:

```
需求 issue #<編號> 已建立，共 N 個 task。
輸入「開始」執行 #<第一個 task 編號>。
```

🛑 Stop; don't start executing on your own.

## Step 7: Execute one by one

One batch = one branch = one PR (`issue-workflow.md` §5). Follow milestone order; start the next batch after the previous PR is merged. Batches with 2+ tasks are developed by a sub-session; roles, questions, fixes and batch order follow `subsession.md`. Reviews (檢查, code review, 安全性檢查) run only when the user asks.

First query open discussion issues under the requirement. If any, list numbers and titles and continue discussing (in the discussion sub-session if it exists); don't run tasks. 🛑 Exceptions: tasks the user says can go first (only those), and discussion issues created by reviews, which don't pause execution (`subsession.md`).

After 「開始」 or 「繼續」, or the user confirms the previous batch is fine, **finish every task of the current batch in order automatically, without stopping or reporting between tasks**. Each time take the first task that is open, has no `question` label, isn't committed yet (no commit on the batch branch whose subject contains `(#<number>)`), and whose dependencies are done (closed, or committed tasks of the same batch).

Per-task flow:

1. For UI tasks in a project with `docs/prototype/` (otherwise skip): before starting, read the prototype page named in the acceptance criteria (`docs/prototype/<page>.html` and its script) and list the screen elements this task covers: sections, fields, buttons, text, order. Implement only those. If the task, requirement issue or spec asks for a screen or operation the prototype lacks, don't design it yourself; stop and ask.
2. Execute. If the task changes features, operations or limits visible to the user:
   - Update the feature spec per the requirement issue's 「規格變更」 (format in `spec.md`).
   - Read `readme.md` and update the matching `README.md` section.
   - Both go in the same commit as the code.
3. Verify: tests pass, build succeeds. For UI, operate it for real and check each item of `### UI 驗收條件` in 「專案專屬（不同步）」 of the project `CLAUDE.md` (if present). With `docs/prototype/`, compare screenshots of the implementation and the prototype side by side against the elements from item 1; fix differences, and stop and ask if the prototype can't be followed.
4. Commit (subject ends with `(#<number>)`) and push to the batch branch.
5. For 需確認 tasks, add `needs-confirmation` to the issue.

Stop midway only in these cases; explain and suggest. 🛑 In a sub-session, don't ask the user directly; follow "Questions" in `subsession.md` and do unaffected tasks meanwhile.

- A topic to discuss: create the discussion issue, then stop to discuss (`issue-workflow.md` §4).
- Several reasonable readings of the requirement where a wrong choice means significant rework.
- The project has `docs/prototype/` and the task, requirement issue or spec asks for something it doesn't draw, or the spec and prototype disagree. Ask 「照原型做」 or 「改成新做法」; for the latter, change the prototype (`docs/prototype/<page>.html` and its script), the spec and the code in one commit. Only the prototype counts: add things agreed in conversation but not drawn to the prototype before implementing.
- A decision beyond the spec (e.g. new dependency, data format change); if it hits an `adr.md` trigger, also ask about an ADR.
- The same error still fails after 2 fixes.
- A task needs splitting, adjusting or adding (see "Other rules").

After all tasks of the batch are committed:

1. Before opening the PR:
   - Every 「規格變更」 entry belonging to this batch is reflected in the specs; if a spec was adjusted during execution, update the requirement issue body too.
   - With `docs/prototype/`, every UI task's screenshots were compared side by side; list the compared screens in the report, and elements not in the prototype that the user agreed to.
   - Compare the batch diff with the `adr.md` triggers; if one is hit without a new ADR, list 「ADR 觸發未記錄」 separately in the report.
2. Open the batch PR: one `Closes #<number>` line per task, plus the tasks to check and what to look for. Report what each task changed, verification results, README changes and what to check after deployment. 🛑 Wait for the user to merge and check the deployment.
3. By the result:
   - Changes requested before merge → change on the batch branch and push; for batches developed by a sub-session, a fix sub-session does it (`subsession.md`). 🛑 Keep waiting.
   - Problem found after merge → reopen the issue and fix it in the next batch.
   - The user says it is fine (e.g. 「確認」「沒問題」) → remove `needs-confirmation` from the whole batch, tick the acceptance criteria, close the milestone.
4. Then say 「<批次名稱> 已完成」; if there is another batch, start it directly without stopping or waiting for 「繼續」. E.g. after 「沒問題」 on batch 1, close it and run batch 2, stopping only when batch 2's PR is open.

Other rules:

- If a task needs splitting, adjusting or adding, propose the change first. 🛑 Change issues only once confirmed.
- If the requirement issue has a handover comment, delete it after the first action has started.
- When all sub-issues are closed and none has `needs-confirmation`, close the requirement issue as completed per `issue-workflow.md` §7 (deleting any handover comment) and report 「<需求標題> 已全部完成」.
- If the user aborts the requirement, follow "Aborted" in `issue-workflow.md` §7 and remove every `needs-confirmation`.

## Handover

When the user types 「交接」 during the flow:

- Comment on the requirement issue per `issue-workflow.md` §6 (or edit the existing handover comment).
- Then report: 「交接備註已寫入 #<編號>。下次輸入 `/req` 即可接續。」
