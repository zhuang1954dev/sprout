---
name: req
description: 'Requirement workflow: sort a requirement into rules (CLAUDE.md / rules), ADRs and feature spec changes, record its tasks in one GitHub issue, execute them batch by batch and close the issue. Without arguments, resumes the open requirement issue.'
argument-hint: '[需求描述]（不帶參數＝接續進度）'
disable-model-invocation: true
---

# req: requirement → discussion → one confirmation → issue → execution

**Don't start implementing** when a requirement arrives. Follow the steps below; at 🛑 stop and wait for the user's reply.

User input: $ARGUMENTS

Templates are in `${CLAUDE_SKILL_DIR}/templates/`; read each only at its step:

| Template | Purpose |
|---|---|
| `spec.md` | feature spec format and rules (steps 5, 7) |
| `adr.md` | ADR format, triggers and replacement rules (steps 4, 7) |
| `issue-plan.md` | task splitting rules and confirmation list (step 6) |
| `progress-summary.md` | progress summary when resuming (step 1) |
| `module-settings.md` | asking for req settings, moving module rules (step 4) |
| `readme.md` | README.md structure (steps 6, 7) |

**Core principle**: the requirement issue (open/closed state, checkboxes, 「待決定」, `needs-confirmation`) is the only record of progress; resume from it in a new conversation. Issue format, labels, development flow, handover and closing all follow `.claude/skills/req/references/issue-workflow.md` ("`issue-workflow.md`" below; "`subsession.md`" is in the same folder).

## Step 1: Determine the state

First query open issues labelled `watching` (excluding PRs) and show one line of numbers only; don't check completion or ask to run them; show nothing if there are none:

```
watching: #<編號>、#<編號>
```

Then query requirement issues in progress: open issues whose body has a `## 需求` section (without `bug`, `watching` or `on-hold`), plus closed ones that still have `needs-confirmation`:

| Situation | Action |
|---|---|
| No argument, one in progress | Read `progress-summary.md`, show the summary. 🛑 After 「繼續」 or 「確認」, go to "Resume point" |
| No argument, none | Ask 「請描述這次的需求」. 🛑 Then step 2 |
| Argument, one in progress | List the titles in progress and ask 「先完成舊的」 or 「追加新需求」. 🛑 Go to "Resume point" or step 2 |
| Argument, none | Step 2 |

Resume point (older issues: treat open discussion sub-issues as 「待決定」 and task sub-issues as tasks, `issue-workflow.md` §1):

1. 「待決定」 has items → continue discussing (`issue-workflow.md` §4).
2. No batches in the body yet → step 4.
3. `needs-confirmation` is set → handle the user's check (step 7, "After the batch").
4. The previous batch's PR is open and not merged → report its link and wait for the user to merge. 🛑 Skip this if the user said 「全部批次完成後才合併」.
5. Otherwise → step 7 with the first batch that has unticked tasks. If the requirement has several batches, check for an existing sub-session of that batch first (`list_sessions`) and give the user its link; create one if there is none.

## Step 2: Understand the requirement

- Ask in this step only if you can't tell what the requirement is and can't go on to scan, **one question at a time**. 🛑 Leave other topics until after the scan.
- When clear enough, restate it in one or two sentences and go on.

## Step 3: Scan the project (read-only)

- Look at the root directory structure: language/framework, module layout, current state.
- Don't re-read the root `CLAUDE.md` and `.claude/rules/`, which are already loaded.
- List open issues by number, title and labels first; read only relevant bodies.
- `docs/specs/`, `docs/adr/`, `README.md` and related modules' `CLAUDE.md`: find the relevant files by keyword search and headings, and read only those files or sections, never the whole directory.
- List every topic to discuss (criteria in `issue-workflow.md` §4): for each item, consider the result when adding, changing, deleting, when two sides differ, by execution order and on failure, and find what the user must decide.
- Change nothing in this step.

## Discussion

- No topics → step 4.
- Otherwise create the requirement issue with 「需求」 and all topics under 「待決定」, link it, and discuss one topic at a time in this conversation (`issue-workflow.md` §4). 🛑 Go to step 4 when all are settled.
- Topics found later in steps 4–6 are handled the same way.

## Step 4: Classify and handle rules

Steps 4–6 only prepare content; everything is shown and confirmed once in step 6. Only the req setting question below stops here.

**First check the req settings** (when a root CLAUDE.md exists):

- No `## req 設定` → read `module-settings.md` and ask per "1. No setting". 🛑
- 模組規範 is 「啟用」 → read `module-settings.md` and run "2. Enabled: move check".

Then classify each thing this requirement brings:

| Kind | Test | Where |
|---|---|---|
| Long-term rule | to be followed when developing (how to write code) | table below |
| Feature spec | current product behaviour (what it does) | listed as spec change in step 5, written to `docs/specs/<feature>.md` in step 7 |
| Architecture decision | hits an `adr.md` trigger | ask in the step 6 list, then `docs/adr/` in step 7 |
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

- Read `adr.md` and compare each trigger. If any is hit, put it in the step 6 list with the question 「要不要寫 ADR」, a recommendation and a draft of 「決定」. Never skip it on your own judgement.
- If the user wants one, follow the template; 「背景」「選項」「決定」 contain only what the user said or what has a source (`#number`), otherwise 「未記錄」.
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

Show the outline together with the step 6 list.

**Case B: root CLAUDE.md exists**

- New long-term rules: list 「建議增補內容」 grouped by location in the step 6 list.
- Nothing to add: go on.

**Rules**

- Confirmed rules and ADRs become tasks of the first batch, with the full text in the issue, so a new conversation can write them.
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
- Make sure `.claude/skills/req/references/issue-workflow.md` exists; propose creating it in the step 6 list if not.
- Feature specs and requirement scope don't go in CLAUDE.md.
- With 模組規範 「停用」, don't create module CLAUDE.md files; leave existing ones alone.
- Write rules in English; UI text and message templates in Traditional Chinese.

## Step 5: Plan spec changes

- Read `spec.md` and find the affected feature specs; add a new spec if no feature matches.
- For what step 4 classified as feature spec, list added/changed/removed entries per spec (format: requirement issue body in `issue-workflow.md`); scope items go in 「本次不包含」.
- If the project has `docs/prototype/`, compare each screen-related entry with the matching prototype page; mark entries it doesn't draw 「原型沒有」 and handle "extend the prototype or drop the entry" as a topic (see "Discussion").
- Every decision must be reflected in the spec changes. Don't edit spec files here; they go into the issue body in step 6.

## Step 6: Confirm once and create the issue

- 「待決定」 must be empty; otherwise go back to "Discussion".
- Read `issue-plan.md` and split the requirement into tasks and batches.
- If there is no root `README.md`, add a task 「依 readme.md 建立 README.md」 (需確認).
- Show the complete confirmation list: rules, ADR, spec changes, tasks with 驗收, and what is not included. Write every entry in full; the user confirms from this list alone. 🛑
- Once confirmed, create the requirement issue (or update the existing one) with the full body from `issue-workflow.md` §1.
- Report the issue link, then ask on its own 「要開始執行第一批嗎？」. 🛑 Confirming the list only covers writing the issue; execute only once the user agrees to this question.
- One batch: go to step 7.
- Several batches: read `subsession.md`, create the first batch's sub-session, report the following and stop. 🛑 Without `create_session`, the second line is 「請開新對話輸入 `/req`，從第一批開始。」

  ```
  需求 issue [#<編號>](<連結>) 已建立，共 N 批、M 個 task。
  第一批已交給[子對話](<連結>)執行，完成後會通知你核對。
  ```

## Step 7: Execute one by one

One batch = one branch = one PR (`issue-workflow.md` §5). A single batch is developed in the current conversation. With several batches, each batch's sub-session runs this step, and the main session only creates sub-sessions and relays notices (`subsession.md`). Reviews (檢查, code review, 安全性檢查) run only when the user asks (`subsession.md`).

**Finish every task of the current batch in order automatically, without stopping or reporting between tasks.** Skip tasks already committed on the batch branch (see the commit subjects). If 「待決定」 has items, settle them first, except for tasks the user says can go first (only those).

Per-task flow:

1. For UI tasks in a project with `docs/prototype/` (otherwise skip): before starting, read the prototype page named in 「驗收」 (`docs/prototype/<page>.html` and its script) and list the screen elements this task covers: sections, fields, buttons, text, order. Implement only those. If the task, requirement issue or spec asks for a screen or operation the prototype lacks, don't design it yourself; stop and ask.
2. Execute. If the task changes features, operations or limits visible to the user:
   - Update the feature spec per the requirement issue's 「規格變更」 (format in `spec.md`).
   - Read `readme.md` and update the matching `README.md` section.
   - Both go in the same commit as the code.
3. Verify: tests pass, build succeeds, the task's 「驗收」 is met. For UI, operate it for real and check each item of `### UI 驗收條件` in 「專案專屬（不同步）」 of the project `CLAUDE.md` (if present). With `docs/prototype/`, compare screenshots of the implementation and the prototype side by side against the elements from item 1; fix differences, and stop and ask if the prototype can't be followed.
4. Commit (subject ends with `(#<number>)`) and push to the batch branch.

Stop midway only in these cases; explain and suggest. 🛑 In a sub-session, ask there and also notify the main session (`subsession.md`).

- A topic to discuss: add it to 「待決定」 and ask (`issue-workflow.md` §4).
- Several reasonable readings of the requirement where a wrong choice means significant rework.
- The project has `docs/prototype/` and the task, requirement issue or spec asks for something it doesn't draw, or the spec and prototype disagree. Ask 「照原型做」 or 「改成新做法」; for the latter, change the prototype (`docs/prototype/<page>.html` and its script), the spec and the code in one commit. Only the prototype counts: add things agreed in conversation but not drawn to the prototype before implementing.
- A decision beyond the spec (e.g. new dependency, data format change); if it hits an `adr.md` trigger, also ask about an ADR.
- The same error still fails after 2 fixes.
- A task needs splitting, adjusting or adding (see "Other rules").

### After the batch

1. Before opening the PR:
   - Every 「規格變更」 entry belonging to this batch is reflected in the specs; if a spec was adjusted during execution, update the issue body too.
   - With `docs/prototype/`, every UI task's screenshots were compared side by side; list the compared screens in the report, and elements not in the prototype that the user agreed to.
   - Compare the batch diff with the `adr.md` triggers; if one is hit without a new ADR, list 「ADR 觸發未記錄」 separately in the report.
2. Open the batch PR (body in `issue-workflow.md` §5), then in one edit tick the finished tasks, and add `needs-confirmation` if the batch has 需確認 tasks. Report the PR link, what changed, verification results and what to check. 🛑 Wait for the user to merge and check the deployment.
3. By the result:
   - Changes requested before merge → change on the batch branch and push. 🛑 Keep waiting.
   - Problem found after merge → untick the task, reopen the issue if closed, and fix it on a new branch and PR.
   - The user says it is fine (e.g. 「確認」「沒問題」) → remove `needs-confirmation`.
4. More batches left: the sub-session sends `[結案]` and the main session creates the next one (without `create_session`: 「第 <n> 批已完成。請開新對話輸入 `/req` 執行下一批。」). None left: make sure the issue is closed (`issue-workflow.md` §7) and report 「<需求標題> 已全部完成」.

Other rules:

- If a task needs splitting, adjusting or adding, propose the change first. 🛑 Change the issue only once confirmed.
- If the issue has a handover comment, delete it after the first action has started.
- If the user aborts the requirement, follow "Aborted" in `issue-workflow.md` §7.

## Handover

When the user types 「交接」 during the flow:

- Comment on the requirement issue per `issue-workflow.md` §6 (or edit the existing handover comment).
- Then report: 「交接備註已寫入 #<編號>。下次輸入 `/req` 即可接續。」
