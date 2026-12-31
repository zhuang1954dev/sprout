---
name: batch-code-review
description: 'Code review of a batch PR''s diff: find bugs, duplicated code, layering and rule violations, verify them, then create issues and wait for instructions. Review only, never changes code. Use only when the user asks for a code review of a batch PR (e.g. 「code review 第三批」); never run on your own.'
argument-hint: '<PR 編號>'
---

# batch-code-review: batch PR → review the diff → create issues

PR number: $ARGUMENTS

Without a PR number, ask which PR to review; don't choose yourself. In a sub-session, notify the main session instead of asking the user.

Main and sub-session roles: `.claude/skills/req/references/subsession.md`. If the user runs this skill directly with no main session, "report to the main session" means report to the user.

## Scope (hard rules)

1. **Review only**: don't change code, commit, push or comment on the PR. After creating issues, wait for instructions.
2. **Only this PR's diff**: between the PR's base and head. Read surrounding code only to judge impact; existing problems outside the diff don't count. E.g. the PR changes function A and unchanged B has a bug: not listed; the PR's change breaks B: listed.
3. **Verified problems only**: each needs `file:line`, concrete conditions and impact, confirmed by reading the code again or running tests. Don't create issues for guesses; list them under 「沒有審查到的項目」.
4. **No padding**: if there are no problems, say so.
5. **Don't operate the UI or compare the prototype**: that is 檢查 (`subsession.md` "Reviews").
6. **Create the issues yourself**: the session running this skill creates issues for everything found, security included, without confirmation from the main session or the user.
7. **Mask all secrets**: give only location and type in issues and reports, never the value.

## Step 1: Get the diff (read-only)

1. Read the PR's base, head, body and linked issues:

   ```bash
   gh api repos/{owner}/{repo}/pulls/<PR number> --jq '{base: .base.ref, head: .head.ref, sha: .head.sha, body: .body}'
   ```

2. Fetch both branches and list the diff. The base may be the previous batch's branch instead of `main`:

   ```bash
   git fetch origin <base> <head>
   git diff --stat origin/<base>...origin/<head>
   git diff origin/<base>...origin/<head>
   ```

3. To read surrounding code or run tests, `git checkout --detach origin/<head>`.
4. Know `CLAUDE.md` and `.claude/rules/` (already loaded), and read the requirement issue with its discussion conclusions. Approaches settled there are not problems.

## Step 2: Review item by item

| Item | Look for |
|---|---|
| Bugs and edge cases | empty values, empty lists, repeated actions, execution order, failure handling, state after undo/redo |
| Duplication and sharing | the same logic twice; a new copy where a shared component or function exists |
| Modular, maintainable, reusable | a file or function doing several jobs, misplaced responsibility, hard-coded one-off conditions (`CLAUDE.md` 「核心原則」) |
| Layers and dependency direction | dependencies violating `CLAUDE.md` 「目錄結構」「開發規範」 or the module rules (`docs/module-workflow.md`). E.g. a component calling IndexedDB, `src/core/` depending on React |
| Project rules | other violations of `CLAUDE.md` or `.claude/rules/`. E.g. hard-coded colours, a new feature without a registered shortcut |
| Tests | important behaviour not covered; name the missing cases |
| Security risks | obvious risks in the diff. E.g. unprocessed external input in `innerHTML`. `/security-audit` covers the whole codebase |

## Step 3: Verify

For each suspected problem:

1. Actually read every piece of code from input to wrong result; if a test can reproduce it, write a temporary local test, run it, delete it, don't commit it.
2. Confirm this PR's diff causes it or contains it.
3. Confirm it isn't required by existing rules, specs or discussion conclusions.

Drop what doesn't hold; put what can't be confirmed under 「沒有審查到的項目」 with the reason.

Grade by impact and sort the report accordingly (security problems use `/security-audit` levels, 「嚴重」 first):

- **高**: data loss or corruption, feature unusable
- **中**: wrong results under certain conditions, or violates layering or project rules
- **低**: no effect on current results but raises the cost of later changes

## Step 4: Create issues

- Search open and closed issues first; don't create duplicates, link the existing one in the report.
- One issue per problem; merge several places with the same cause into one and list every location.
- Type, body, source note and linking follow "Creating issues" under "Reviews" in `subsession.md`:

  | Problem | Issue |
  |---|---|
  | bug | bug issue (`bug` + `scope:*`), body per `.claude/skills/bugfix/templates/issue-body.md` |
  | structure, rules, missing tests | `enhancement` + `scope:*`, task issue body |
  | security | title, body and label per "Recording" in `.claude/skills/security-audit/SKILL.md`, level per its "Severity" |
  | needs the user's decision | discussion issue |

- State severity, `file:line`, conditions and impact in 「現象」 (bug), 「內容」 (`enhancement`) or 「問題」 (discussion).
- No confirmation before creating; don't add `needs-confirmation`.

## Step 5: Report to the main session

```markdown
**主題：PR [#<編號>](<連結>) 的 code review**

**結論**：找到 N 個問題（嚴重 N／高 N／中 N／低 N，沒有的等級省略）；沒有問題時寫「沒有找到問題」。

**issue（依嚴重程度排序）**
1. [高] [#<編號>](<連結>) <標題>：<一句話說明影響>

**審查過而沒有問題的範圍**
- <審查項目或檔案>

**沒有審查到的項目**
- <項目>：<原因>
```

- Omit empty sections except 「沒有審查到的項目」, which says 「無」.
- Then wait. Issues the user names are fixed by a fix sub-session, not here.
