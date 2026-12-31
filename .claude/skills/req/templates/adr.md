# ADR template

Location: `docs/adr/<4-digit number>-<english-kebab-case>.md` (e.g. `0001-tailwind-css.md`), numbers increasing and never reused. If `### ADR 觸發條件` in 「專案專屬（不同步）」 of the project `CLAUDE.md` sets another location or format, follow it. ADRs are written in Traditional Chinese.

ADRs record only architecture-level decisions: why, and which options were considered. Rules to follow still go in `CLAUDE.md`, with an ADR link after the entry.

## Triggers

If a change hits any of these, ask the user 「要不要寫 ADR」; never skip on your own judgement:

1. A dependency is added or removed (e.g. dependencies/devDependencies in `package.json`, `PackageReference` in `.csproj`)
2. 「技術選型」「目錄結構」「開發規範」 or 「req 設定」 in `CLAUDE.md` changes
3. A top-level directory under `src/` is added or removed
4. The user explicitly says 「記成 ADR」
5. A condition listed in `### ADR 觸發條件` in 「專案專屬（不同步）」 of the project `CLAUDE.md` (skip if absent), e.g.:

   ```markdown
   ## 專案專屬（不同步）

   ### ADR 觸發條件

   - Data format change: types in `src/core/model.ts`
   ```

## Rules

- 「背景」「選項」「決定」 contain only what the user said or what has a source (`#number`); sections without a source say 「未記錄」, no guessing.
- Adopted ADRs are never edited. To overturn one, add a new ADR and change only the old one's 「狀態」 to 「已被 <編號> 取代」.

---

```markdown
# <編號> <決策標題>

- 狀態：已採用｜已被 <編號> 取代
- 日期：YYYY-MM-DD
- 相關：#<issue 編號>

## 背景

<要解決的問題、限制條件>

## 選項

- <選項 A>：<優缺點>
- <選項 B>：<優缺點>

## 決定

<選了什麼、理由>

## 後果

<帶來的限制、之後要注意的事>
```
