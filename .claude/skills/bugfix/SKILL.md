---
name: bugfix
description: 'Bug fix workflow: describe → reproduce (failing test) → find the cause → fix plan → fix and verify. Progress is kept in the step checkboxes of the GitHub bug issue, closed when done. Without arguments, resumes the open bug issue.'
argument-hint: '[bug 描述]（不帶參數＝接續進度）'
disable-model-invocation: true
---

# bugfix: describe → reproduce → cause → plan → fix and verify

**Don't start fixing** when a bug arrives. Follow the steps below; at 🛑 stop and wait for the user's reply.

User input: $ARGUMENTS

Template `${CLAUDE_SKILL_DIR}/templates/issue-body.md` (bug issue body format and marking rules): read it when creating the issue in step 2.

**Core principles**

- The step checkboxes in the bug issue body are the only record of progress; `- [x]` means the user confirmed. Issue format, labels, development flow, handover and closing follow `.claude/skills/req/references/issue-workflow.md` ("`issue-workflow.md`" below).
- Minimal fix: only this bug; no side refactoring or unrelated changes.
- Reproduce before fixing: write a failing test if it can be automated; the same test must pass after the fix.
- Discuss first: while discussion issues are open, don't run the next step, except steps the user says can go first (`issue-workflow.md` §4).
- State the origin: always there, or caused by a particular change (git log / blame as evidence).

## Step 1: Determine the state

First query open issues labelled `watching` (excluding PRs) and show one line of numbers only; don't check completion or ask to run them; show nothing if there are none:

```
watching: #<編號>、#<編號>
```

Then query open issues labelled `bug`, without `watching`, whose body has the B1–B5 step list:

| Situation | Action |
|---|---|
| No argument, bug in progress | List the bug issues (number, title), current step and any open discussion issues. 🛑 After 「繼續」, settle the open discussion issues first, then resume from the first unticked step |
| No argument, none in progress | Ask 「請描述這個 bug」. 🛑 Then step 2 |
| Argument, bug in progress | List numbers and titles in progress and ask 「先完成舊的」 or 「追加新 bug」. 🛑 |
| Argument, none in progress | Step 2 |

## Step 2: Create the bug issue (B1 描述)

- Restate in one or two sentences: symptom, conditions, expected result, actual result. Ask only if the symptom is unclear and the issue can't be written, **one question at a time**. 🛑
- Check the feature specs in `docs/specs/` (search first, read only relevant sections) and give the basis for the expected result (which entry of which spec; 「規格未定義」 if not covered).
- If the spec explicitly describes the actual result, say it is not a bug and suggest `/req`. 🛑
- Once confirmed, read `issue-body.md` and create the bug issue (`bug` + `scope:*`).
- If there are topics to discuss (e.g. 「規格未定義」 needs a decision on the expected result), create them all as discussion issues under the bug issue and discuss one by one. 🛑 When all are closed, add the conclusions to the bug issue body.
- Tick B1 only when there is nothing to discuss or everything is settled.
- If related to an open requirement issue, add 「相關需求：#<編號>」 to the body.
- After ticking B1, report the issue link and 「輸入『繼續』執行 B2」. 🛑

## Step 3: Step by step (B2–B5)

After 「繼續」, **do one step at a time** and say what you will do before each. Tick steps by editing the issue body.

If a topic comes up during a step, create the discussion issue first; tick the current step and go on only after all are settled. Confirming the cause (B3) and the plan (B4) are fixed confirmations and need no discussion issue.

### B2 重現

- Read the related code (read-only) and find the smallest reproduction.
- Prefer a failing automated test; run it and show the failure message.
- If it can't be automated (needs a database, external system or manual operation), write manual steps and ask the user to reproduce it.
- 🛑 Tick B2 once the user confirms it is the problem they saw.

### B3 找出原因

- Point to the code (`file:line`) and explain the path from input to wrong result.
- Say whether it was always there or caused by a change; give the commit if certain.
- List other places with the same problem (same pattern, shared code). Only list them; don't widen the fix.
- Spec verdict (one of three): 程式未依規格／規格未定義／規格寫錯.
- Mark inferences not actually run as 「未驗證」.
- 🛑 Tick B3 once the user confirms the cause.

### B4 修正方案（需確認）

- Propose the smallest fix: which files, how, with draft code.
- Describe the impact: affected features, tests to adjust.
- With several workable options, recommend one with reasons; don't list options you wouldn't use.
- If B3 says 「規格未定義」 or 「規格寫錯」, include 「規格變更」 (spec file + added/changed/removed entries, format in `.claude/skills/req/templates/spec.md`); write it into the issue body once confirmed.
- Compare with the triggers in `.claude/skills/req/templates/adr.md`; if hit, list them and ask whether to write an ADR; never skip on your own judgement.
- Add `needs-confirmation`. 🛑 Once confirmed, remove the label and tick B4.

### B5 修正與驗證（需確認）

- Fix as confirmed, nothing beyond the plan.
- If the issue has 「規格變更」, update the spec in the same commit; also write any confirmed ADR to `docs/adr/`.
- Verify:
  - The failing test from B2 passes.
  - If the project has a warning baseline, a full rebuild adds no warnings.
  - All tests pass.
  - Every 「規格變更」 entry is reflected in the spec.
- Commit (subject ends with `(#<number>)`), push and open a PR (first line `Closes #<number>`).
- Add `needs-confirmation`; give the PR link, verification results and what the user should check (e.g. parts needing manual testing). 🛑
  - Changes requested → change on the same branch and push; if already merged, reopen the issue and fix. 🛑 Keep waiting.
  - Confirmed → remove `needs-confirmation`, tick B5, then:
    - If merging didn't close the issue, close it as completed.
    - If it has 「相關需求」, comment one line on that requirement issue linking to this bug issue.
    - Report 「#<編號> <bug 標題> 已完成並結案」.

## Other rules

- If the cause or scope turns out different, explain and propose the adjustment first. 🛑 Change the issue only once confirmed.
- If the user decides not to fix (e.g. keep as is, handled by another requirement), close per "Won't fix" in `issue-workflow.md` §7.
- If the bug issue has a handover comment, delete it after the first action has started.

## Handover

When the user types 「交接」 during the flow:

- Comment on the bug issue per `issue-workflow.md` §6 (or edit the existing handover comment); 「進行中」 states the current step, and 「線索：<已確認或推論中的原因、相關檔案:行號；未驗證的要標明>」 may be added.
- Then report: 「交接備註已寫入 #<編號>。下次輸入 `/bugfix` 即可接續。」
