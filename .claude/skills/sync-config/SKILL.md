---
name: sync-config
description: 'Copy .claude/ (skills, hooks, rules, settings) from the claude-config repo into the current project and merge it; list the differences in a table first, then apply, commit, push and open a PR once confirmed.'
disable-model-invocation: true
---

# sync-config: `claude-config` → current project

`.claude/` in `zhuang1954dev/claude-config` is the global version shared by all projects. At 🛑 stop and wait for the user's reply.

Read `## 專案專屬（不同步）` in the root `CLAUDE.md` first: files it says not to overwrite or add are only listed as differences, and are left out in step 3 unless the user chooses them.

## Merge rules

| Content | Handling |
|---|---|
| Same-named files in `skills/`, `hooks/`, `rules/` | overwrite with the `claude-config` version |
| Only in `claude-config` | add to the project |
| Only in the project | keep |
| `settings.json` | merge: keep project settings, add hooks only `claude-config` has |
| `settings.local.json` | ignore |
| Root `CLAUDE.md` | not synced; project-specific content goes in `## 專案專屬（不同步）` |

## Step 1: Get `claude-config`

- Clone into a new temporary directory (`<clone>` below):

  ```bash
  git clone --depth 1 https://github.com/zhuang1954dev/claude-config <clone>
  ```

- If a cloud session has no access, first add `zhuang1954dev/claude-config` with `add_repo` (`access: read`).
- If it still fails, report the error and stop. 🛑

## Step 2: List differences (read-only)

Run in the project root (replace `<clone>` with the real path):

```bash
SRC="<clone>/.claude"
(cd "$SRC" && find skills hooks rules -type f | sort) | while IFS= read -r f; do
  if [ ! -e ".claude/$f" ]; then echo "新增 $f"
  elif ! cmp -s "$SRC/$f" ".claude/$f"; then echo "修改 $f"; diff -u ".claude/$f" "$SRC/$f"
  fi
done
find .claude -type f ! -name settings.local.json | sed 's#^\.claude/##' | sort | while IFS= read -r f; do
  [ -e "$SRC/$f" ] || echo "保留 $f"
done
diff -u .claude/settings.json "$SRC/settings.json"
```

If there are none, report 「已是最新，不需要同步」 and finish.

Otherwise list them in one table, one row per file. 🛑 Wait for confirmation.

| 檔案 | 狀態 | 舊流程（本專案） | 新流程（`claude-config`） |
|---|---|---|---|
| `rules/report-style.md` | 新增 | 無 | 回報格式與範例 |
| `skills/bugfix/SKILL.md` | 修改 | 沒有討論 issue 流程 | 討論完才進行下一個步驟 |
| `skills/deploy/SKILL.md` | 保留 | 本專案的部署流程 | 維持不變 |

- The table is an example; fill it from the diff. 「舊流程」 and 「新流程」 each state the concrete difference in one sentence, never 「有更新」 or 「內容調整」.
- 狀態: `新增`, `修改`, `合併` (`settings.json`), `保留`.
- Below the table, list each piece of project content that overwriting would remove, and how to handle it:
  - Project-specific (e.g. ADR triggers, UI acceptance criteria): move to `## 專案專屬（不同步）` in `CLAUDE.md`.
  - Improvement to the shared flow missing from `claude-config`: propose updating `claude-config` first; don't overwrite the file until confirmed.

## Step 3: Apply and commit

1. Switch to a new working branch (branch rules in `.claude/skills/req/references/issue-workflow.md`; in a cloud session with an assigned branch, use that).
2. Write the project-specific content confirmed in the previous step into `CLAUDE.md`.
3. Run in the project root, leaving out the files not to overwrite or add (copy the remaining files one by one instead of the `cp -R` line when there are any):

   ```bash
   SRC="<clone>/.claude"
   mkdir -p .claude
   for d in skills hooks rules; do cp -R "$SRC/$d" .claude/; done
   node - "$SRC/settings.json" .claude/settings.json <<'JS'
   const fs = require('node:fs');
   const [src, dst] = process.argv.slice(2);
   const from = JSON.parse(fs.readFileSync(src, 'utf8'));
   const to = fs.existsSync(dst) ? JSON.parse(fs.readFileSync(dst, 'utf8')) : {};
   const before = JSON.stringify(to);
   for (const [event, groups] of Object.entries(from.hooks ?? {})) {
     to.hooks ??= {};
     to.hooks[event] ??= [];
     for (const group of groups) {
       const same = to.hooks[event].filter((g) => g.matcher === group.matcher);
       const known = new Set(same.flatMap((g) => g.hooks.map((h) => h.command)));
       const missing = group.hooks.filter((h) => !known.has(h.command));
       if (missing.length === 0) continue;
       if (same.length > 0) same[0].hooks.push(...missing);
       else to.hooks[event].push({ ...group, hooks: missing });
     }
   }
   if (JSON.stringify(to) !== before) fs.writeFileSync(dst, JSON.stringify(to, null, 2) + '\n');
   JS
   ```

4. Run the step 2 comparison again; only 「保留」 and the left-out files should remain.
5. Commit with subject `chore: 同步 claude-config 的 .claude`. 🛑 Wait for confirmation to push and open a PR.

## Step 4: Push and open a PR

- Push to the working branch; never push to `main` or force push.
- Open the PR with REST (`gh api repos/{owner}/{repo}/pulls`), with the step 2 table in the body.
- Report the PR link; the user merges.
