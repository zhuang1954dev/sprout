# req settings: 模組規範

Stored in the project root `CLAUDE.md` in this fixed format:

```markdown
## req 設定

- 模組規範：停用
```

The value is only 「啟用」 or 「停用」. To change it later the user edits that line; the skill has no switch command.

| Value | Behaviour |
|---|---|
| 啟用 | long-term rules of a single module go in `<module dir>/CLAUDE.md` |
| 停用 | don't create module CLAUDE.md files; long-term rules go only in the root CLAUDE.md or `.claude/rules/`; leave existing module CLAUDE.md files alone |

---

## 1. No setting: ask

Suggest a value from the step 3 scan:

- 「啟用」: clear module directories (e.g. `src/<module>/`, `packages/<module>/`) whose rules differ.
- 「停用」: single-purpose project, unclear module boundaries, or small project.

Ask with:

```
這個專案還沒有 req 設定。

模組規範：建議「<啟用/停用>」
理由：<依掃描結果說明>

（啟用：允許為單一模組建立 <模組>/CLAUDE.md
 停用：長期規範只寫入根目錄 CLAUDE.md 或 .claude/rules/）

輸入「確認」採用建議，或輸入「啟用」/「停用」。
```

🛑 After the reply, write the `## req 設定` section into the root CLAUDE.md and continue step 4.

If there is no root CLAUDE.md (step 4, case A), don't ask separately; include the setting in the CLAUDE.md outline.

---

## 2. Enabled: move check

Run on every step 4 (no need to know when it was enabled).

1. Find rules in the root CLAUDE.md that apply to a single module only.
2. None → continue step 4 without reporting.
3. Some → list the suggested moves:

```
以下規範只適用於單一模組，建議搬到模組 CLAUDE.md：

→ <模組目錄>/CLAUDE.md
  - <規範>
  - <規範>

→ <模組目錄>/CLAUDE.md
  - <規範>

輸入「確認」搬移，或告知要調整的地方。
```

4. 🛑 Once confirmed, remove them from the root CLAUDE.md and write them into the module's CLAUDE.md (create if missing).
5. Continue step 4 with this requirement's rules.

`.claude/rules/` is not checked: rules with `paths:` already load on demand.
