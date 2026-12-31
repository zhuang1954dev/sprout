# Feature spec template

Location: `docs/specs/<feature>.md` (English kebab-case, e.g. `clipboard.md`, no date). Specs are written in Traditional Chinese.

Rules:

- One spec per feature; each rule appears in one file only. Entry points (buttons, shortcuts) go in the feature's file; cross-feature rules in `overview.md`.
- Current behaviour only: no 「這次改了什麼」, dates, task records or code paths; changes go in 「規格變更」 of the requirement or bug issue.
- Rules with 2+ outcomes or exceptions are written as scenarios (前提／操作／結果); single-outcome rules as a list. Everything must be verifiable.
- 「不包含」 lists only what is explicitly not done now; once done, delete it there and write it in 「規格」. Scope of a single requirement goes in the issue's 「本次不包含」, not here.
- Change the spec in the same commit as the code; it takes effect when the PR merges.
- Delete empty subsections entirely.

---

```markdown
# <功能名稱>

- 涉及模組：<core, components, ...>

## 規格

### 入口
- <按鈕、快捷鍵、手機操作位置>

### 行為
- <單一結果的規則>

#### 情境：<有分支或例外的規則名稱>
- 前提：<狀態>
- 操作：<動作>
- 結果：<可驗證的結果>

### 限制
- <停用條件、容量、例外情況>

## 不包含

- <目前明確不做的事>
```

「涉及模組」: single-module projects may omit this line.
