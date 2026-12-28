---
name: push-config
description: 把目前專案 .claude/ 中改好的共用規則、skills、hooks 送回 claude-config repo，先用表格列出差異，由使用者選擇要送回的項目，確認後才套用、commit、push 並開 PR。
disable-model-invocation: true
---

# push-config：目前的專案 → `claude-config`

方向與 `/sync-config` 相反：`/sync-config` 把共用版本複製到專案，`/push-config` 把專案裡的改進送回共用版本。標示 🛑 的地方必須停下，等使用者回覆後才繼續。

## 送回規則

| 內容 | 處理方式 |
|---|---|
| `skills/`、`hooks/`、`rules/` 的同名檔案 | 只送回使用者選擇的差異；`claude-config` 才有的內容保留 |
| 只存在於專案的檔案 | 預設不送回，使用者選擇後才新增 |
| 只存在於 `claude-config` 的檔案 | 不處理，不刪除 |
| `settings.json` | 只補上使用者選擇的 hook，其他設定不送回 |
| `settings.local.json`、根目錄 `CLAUDE.md` | 不送回 |

- 比對的是專案 `origin/main` 的版本。還沒合併到 `main` 的修改不送回；有這種修改時，在表格下方列出。
- 只修改 `claude-config`，不修改目前的專案。

## 第一步：取得 `claude-config`

- clone 到新的暫存目錄（以下稱 `<clone>`），需要完整的修改紀錄，不加 `--depth`：

  ```bash
  git clone https://github.com/zhuang1954dev/claude-config <clone>
  ```

- 雲端 session 沒有存取權限時，先用 `add_repo` 加入 `zhuang1954dev/claude-config`（`access: push`）。
- 仍然失敗時，回報錯誤訊息並停下。🛑

## 第二步：列出差異（唯讀）

在專案根目錄執行（把 `<clone>` 換成實際路徑）：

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

- `專案較舊`：專案的內容是 `claude-config` 以前的版本，不送回，建議執行 `/sync-config`。
- `修改`：diff 中 `+` 是專案才有的內容，`-` 是 `claude-config` 才有的內容。
- 最後兩個指令列出還沒合併到 `main` 的修改。

沒有 `修改`、`專案才有`，`settings.json` 也沒有專案才有的 hook 時，回報「沒有需要送回的內容」並結束。

有差異時，用一張表格列出，每個差異一列並編號。🛑 等使用者選擇要送回的編號。

| 編號 | 檔案 | 狀態 | 現在（`claude-config`） | 改成（本專案） | 建議 |
|---|---|---|---|---|---|
| 1 | `rules/report-style.md` | 修改 | 只寫 issue 編號 | issue 和 PR 一律附連結 | 送回 |
| 2 | `skills/deploy/SKILL.md` | 專案才有 | 無 | 本專案的部署流程 | 不送回：只適用本專案 |

- 上表是範例，實際內容依 diff 填寫；「現在」「改成」各用一句話寫出具體差別，不寫「有更新」「內容調整」。
- 「建議」依內容判斷：其他專案也適用的寫「送回」；含有專案名稱、專案目錄（例如 `src/core/`）或專案專屬流程的寫「不送回」，並附一句理由。
- `claude-config` 才有、送回時會保留的內容，在表格下方逐條列出。兩邊改了同一段時，列出兩種內容，請使用者選擇。

## 第三步：套用並 commit

1. 在 `<clone>` 從 `origin/main` 建立 branch `claude/push-config-<日期時間>`，例如 `claude/push-config-20261228123000`。
2. 套用使用者選擇的項目：
   - 整個檔案的差異都要送回，而且沒有 `claude-config` 才有的內容時，用 `git show "origin/main:<檔案>"` 的輸出覆蓋。
   - 其他情況只修改選擇的段落，不覆蓋整個檔案。
   - `settings.json` 只加入選擇的 hook。
3. 執行 `git -C "<clone>" diff` 與 `git -C "<clone>" status -s`，確認只包含使用者選擇的項目。
4. commit，subject 寫出送回的內容，例如 `docs(rules): 回覆提到 issue 和 PR 時一律附連結`。🛑 等使用者確認 push 並開 PR。

## 第四步：push 並開 PR

- 在 `<clone>` push 到工作 branch，不直接 push 到 `main`、不 force push。
- 用 REST 開 PR（`gh api repos/zhuang1954dev/claude-config/pulls`），內文附上送回項目的差異表。
- 回報 PR 連結，由使用者合併。合併後，其他專案執行 `/sync-config` 取得更新。
