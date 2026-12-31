# Issue splitting rules and confirmation list

Issue format, labels and development flow: `.claude/skills/req/references/issue-workflow.md`. This file only covers how to split and how to list for confirmation.

## Splitting

- Split tasks only after all discussion issues of the requirement are closed; every conclusion maps to at least one task's content or acceptance criteria, or to 「本次不包含」.
- A task is one thing that can be completed and verified on its own, with at least one commit.
- Tasks whose output the user must check (e.g. UI, data clean-up, design documents) are marked 需確認 and get `needs-confirmation` on execution.
- List only real ordering dependencies.

## Batches

Each requirement has at least one batch; one batch = one milestone = one PR. Conditions:

1. After deployment, a complete usable feature can be checked; no half-finished screens.
2. Aim for 1–3 需確認 tasks per batch so problems show up early in the deployment.
3. Within a batch, no task depends on a 需確認 task of the same batch; move the depended-on task to the previous batch.

Milestone name: `<需求標題>：<批次目標>`.

## Confirmation list

Show this list before creating issues:

```
需求 issue：<需求標題>
規格變更：<受影響的功能規格檔名，例如 view.md、canvases.md>

milestone 1：<需求標題>：<批次目標>（子對話開發）
1. <task 標題>｜<類型>｜<scope>｜需確認
2. <task 標題>｜<類型>｜<scope>｜依賴 1

milestone 2：<需求標題>：<批次目標>
3. <task 標題>｜<類型>｜<scope>｜依賴 1

輸入「確認」建立 issue，或告知需要調整的地方。
```

- Dependencies use list numbers and become `#<number>` after creation.
- Mark milestones with 2+ tasks 「（子對話開發）」; rules in `.claude/skills/req/references/subsession.md`.
- Omit 「需確認」 and 「依賴」 where they don't apply.
