# Task splitting and confirmation list

Issue format and development flow: `.claude/skills/req/references/issue-workflow.md`. This file only covers how to split and how to list for confirmation.

## Splitting

- Split only after 「待決定」 is empty; every decision maps to at least one task's content or 「驗收」, or to 「本次不包含」.
- A task is one thing that can be completed and verified on its own, with at least one commit and one line of 「驗收」.
- Tasks whose output the user must check (e.g. UI, data clean-up, design documents) are marked 「（需確認）」.
- List tasks in execution order. Mention a dependency only when the order doesn't make it obvious.

## Batches

Default to one batch. Split into several only when needed to meet these conditions; one batch = one PR:

1. After deployment, a complete usable feature can be checked; no half-finished screens.
2. Aim for 1–3 需確認 tasks per batch so problems show up early in the deployment.
3. Within a batch, no task depends on a 需確認 task of the same batch; move the depended-on task to the previous batch.

## Confirmation list

Show everything in full before creating the issue; omit sections without content:

```
需求：<需求標題>｜<類型>｜<scope>

規範增補
- <存放位置>：<完整內容>

ADR
- 命中：<觸發條件>。要不要寫 ADR？推薦<寫／不寫>：<理由>
- 決定草稿：<內容>

規格變更
- <功能>.md
  - 新增：<條目>
  - 修改：<原條目> → <新條目>
  - 移除：<條目>

第一批：<目標>
1. <task>（需確認）
   驗收：<可驗證的結果>
2. <task>
   驗收：<可驗證的結果>

本次不包含
- <項目>

輸入「確認」建立 issue，或告知需要調整的地方。
```

- 「確認」 here only writes the issue; whether to execute is asked separately afterwards (`SKILL.md` step 6).
