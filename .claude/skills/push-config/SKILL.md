---
name: push-config
description: 'Send improved shared rules, skills and hooks from this project''s .claude/ back to the claude-config repo; list the differences in a table, let the user choose, then apply, commit, push and open a PR once confirmed.'
disable-model-invocation: true
---

# push-config: current project → `claude-config`

The opposite of `/sync-config`: that copies the shared version into a project, this sends a project's improvements back. At 🛑 stop and wait for the user's reply.

Read `## 專案專屬（不同步）` in the root `CLAUDE.md` first and mention any layout or language differences it describes.

## Rules

| Content | Handling |
|---|---|
| Same-named files in `skills/`, `hooks/`, `rules/` | send back only the differences the user chooses; keep what only `claude-config` has |
| Only in the project | not sent by default; added only if the user chooses it |
| Only in `claude-config` | leave it, don't delete |
| `settings.json` | add only the hooks the user chooses; send no other settings |
| `settings.local.json`, root `CLAUDE.md` | not sent |

- Compare the project's `origin/main`. Changes not merged to `main` are not sent; list them below the table if any.
- Change only `claude-config`, never the current project.

## Step 1: Get `claude-config`

- Clone into a new temporary directory (`<clone>` below) with full history, no `--depth`:

  ```bash
  git clone https://github.com/zhuang1954dev/claude-config <clone>
  ```

- If a cloud session has no access, first add `zhuang1954dev/claude-config` with `add_repo` (`access: push`).
- If it still fails, report the error and stop. 🛑

## Step 2: List differences (read-only)

Run in the project root (replace `<clone>` with the real path):

```bash
CONFIG="<clone>"
git fetch -q origin main
git ls-tree -r --name-only origin/main .claude/skills .claude/hooks .claude/rules | while IFS= read -r f; do
  blob=$(git rev-parse "origin/main:$f")
  if [ ! -e "$CONFIG/$f" ]; then echo "專案才有 $f"
  elif [ "$blob" = "$(git -C "$CONFIG" rev-parse "HEAD:$f")" ]; then :
  elif [ -n "$(git -C "$CONFIG" log --format=%h --find-object="$blob" -- "$f")" ]; then echo "專案較舊 $f"
  else echo "修改 $f"; git show "origin/main:$f" | diff -u "$CONFIG/$f" -
  fi
done
git show origin/main:.claude/settings.json | diff -u "$CONFIG/.claude/settings.json" -
git diff --stat "$(git merge-base HEAD origin/main)" -- .claude
git status -s .claude
```

- `專案較舊`: the project has an older `claude-config` version; don't send it, suggest `/sync-config`.
- `修改`: in the diff, `+` is only in the project, `-` only in `claude-config`.
- The last two commands list changes not merged to `main` yet.

If there is no `修改` or `專案才有`, and `settings.json` has no project-only hook, report 「沒有需要送回的內容」 and finish.

Otherwise list them in one numbered table, one row per difference. 🛑 Wait for the user to choose numbers.

| 編號 | 檔案 | 狀態 | 現在（`claude-config`） | 改成（本專案） | 建議 |
|---|---|---|---|---|---|
| 1 | `rules/report-style.md` | 修改 | 只寫 issue 編號 | issue 和 PR 一律附連結 | 送回 |
| 2 | `skills/deploy/SKILL.md` | 專案才有 | 無 | 本專案的部署流程 | 不送回：只適用本專案 |

- The table is an example; fill it from the diff. 「現在」 and 「改成」 each state the concrete difference in one sentence, never 「有更新」 or 「內容調整」.
- 「建議」: 「送回」 if other projects can use it; 「不送回」 with a one-sentence reason if it contains the project name, project directories (e.g. `src/core/`) or a project-specific flow.
- Below the table, list what only `claude-config` has and will be kept. If both sides changed the same passage, show both and let the user choose.

## Step 3: Apply and commit

1. In `<clone>`, branch from `origin/main` as `claude/push-config-<datetime>`, e.g. `claude/push-config-20261228123000`.
2. Apply the chosen items:
   - If the whole file's differences are chosen and `claude-config` has nothing of its own there, overwrite with the output of `git show "origin/main:<file>"`.
   - Otherwise change only the chosen passages.
   - In `settings.json`, add only the chosen hooks.
3. Run `git -C "<clone>" diff` and `git -C "<clone>" status -s` to confirm only the chosen items are included.
4. Commit with a subject stating what was sent back, e.g. `docs(rules): 回覆提到 issue 和 PR 時一律附連結`. 🛑 Wait for confirmation to push and open a PR.

## Step 4: Push and open a PR

- In `<clone>`, push to the working branch; never push to `main` or force push.
- Open the PR with REST (`gh api repos/zhuang1954dev/claude-config/pulls`), with the table of sent items in the body.
- Report the PR link; the user merges. After merging, other projects run `/sync-config` to update.
