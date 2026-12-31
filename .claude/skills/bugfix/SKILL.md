---
name: bugfix
description: 'Bug fix workflow: describe → reproduce (failing test) → find the cause → fix plan → fix and verify. Progress is kept in the GitHub bug issue, closed when done. Without arguments, resumes the open bug issue.'
argument-hint: '[bug 描述]（不帶參數＝接續進度）'
disable-model-invocation: true
---

# bugfix: reproduce → cause and plan → 🛑 → fix and verify → 🛑

**Don't change product code before the plan is confirmed.** Stop at 🛑 and wait for the user's reply. Normally there are two stops: cause and plan, then the finished fix.

User input: $ARGUMENTS

Template `${CLAUDE_SKILL_DIR}/templates/issue-body.md` (bug issue body): read it when creating the issue.

**Core principles**

- The bug issue is the only record of progress. Labels, development flow, handover and closing follow `.claude/skills/req/references/issue-workflow.md` ("`issue-workflow.md`" below).
- Minimal fix: only this bug; no side refactoring or unrelated changes.
- Reproduce before fixing: write a failing test if it can be automated; the same test must pass after the fix.
- State the origin: always there, or caused by a particular change (git log / blame as evidence).

## Step 1: Determine the state

First query open issues labelled `watching` (excluding PRs) and show one line of numbers only; don't check completion or ask to run them; show nothing if there are none:

```
watching: #<編號>、#<編號>
```

Then query issues labelled `bug` whose body has a `## 現象` section, without `watching` or `on-hold`: open ones, plus closed ones that still have `needs-confirmation`:

| Situation | Action |
|---|---|
| No argument, bug in progress | List number, title and what it is waiting for. 🛑 After 「繼續」, resume from the first unticked box under 「進度」 |
| No argument, none in progress | Ask 「請描述這個 bug」. 🛑 Then step 2 |
| Argument, bug in progress | List numbers and titles in progress and ask 「先完成舊的」 or 「追加新 bug」. 🛑 |
| Argument, none in progress | Step 2 |

Older issues with B1–B5 boxes: B1–B4 unticked → step 2 from what is missing; only B5 unticked → step 3.

## Step 2: Reproduce, find the cause, propose the plan

Do all of this without stopping, then report once.

1. Symptom: if it is too unclear to investigate, ask, **one question at a time**. 🛑
2. Expected result: search `docs/specs/` and read only relevant sections; cite the entry it is based on, or 「規格未定義」. If the spec explicitly describes the actual result, say it is not a bug and suggest `/req`. 🛑
3. Reproduce with the smallest failing automated test and keep the failure message. If it can't be automated (needs a database, external system or manual operation), write manual steps; ask the user to reproduce only if you can't confirm the problem from the code. 🛑
4. Cause: the code (`file:line`) and the path from input to wrong result; always there or caused by a change (give the commit if certain); other places with the same problem (list only, don't widen the fix). Mark inferences not actually run as 「未驗證」.
5. Spec verdict (one of three): 程式未依規格／規格未定義／規格寫錯. For the last two, include 「規格變更」 (format in `.claude/skills/req/templates/spec.md`).
6. Plan: the smallest fix, which files and how; affected features and tests to adjust. If workable options give different results for the user, list them with a recommendation.
7. Compare with the triggers in `.claude/skills/req/templates/adr.md`; if hit, list them and ask whether to write an ADR; never skip on your own judgement.
8. Create the bug issue with 「現象」 and 「原因與方案」 filled in, and report the link, how it was reproduced, the cause and the plan in full, so the user can check that it is the problem they saw. 🛑

If the user says it is a different problem, update the issue and repeat this step. Once confirmed, tick 「原因與方案已確認」 and go straight to step 3. Confirmation covers the fix, commit, push and PR.

## Step 3: Fix and verify

- Fix as confirmed, nothing beyond the plan.
- If the issue has 「規格變更」, update the spec in the same commit; also write any confirmed ADR to `docs/adr/`.
- Verify:
  - The failing test from step 2 passes; all tests pass.
  - If the project has a warning baseline, a full rebuild adds no warnings.
  - Every 「規格變更」 entry is reflected in the spec.
- Commit (subject ends with `(#<number>)`), push and open the PR (body in `issue-workflow.md` §5).
- Add `needs-confirmation`; give the PR link, verification results and what the user should check (e.g. parts needing manual testing). 🛑
  - Changes requested → change on the same branch and push; if already merged, reopen the issue and fix. 🛑 Keep waiting.
  - Confirmed → remove `needs-confirmation`, tick 「修正已核對」, close the issue as completed if merging didn't, and report 「#<編號> <bug 標題> 已完成並結案」.

## Other rules

- If the cause or scope turns out different during the fix, explain and propose the adjustment first. 🛑 Continue only once confirmed.
- If the user decides not to fix (e.g. keep as is, handled by another requirement), close per "Won't fix" in `issue-workflow.md` §7.
- If the bug issue has a handover comment, delete it after the first action has started.

## Handover

When the user types 「交接」 during the flow:

- Comment on the bug issue (create it first if it doesn't exist yet) per `issue-workflow.md` §6 (or edit the existing handover comment); 「進行中」 states what is done and what is next, and 「線索：<已確認或推論中的原因、相關檔案:行號；未驗證的要標明>」 may be added.
- Then report: 「交接備註已寫入 #<編號>。下次輸入 `/bugfix` 即可接續。」
