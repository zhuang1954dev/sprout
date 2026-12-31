# Bug issue body

Used when creating a bug issue. The title states the symptom; labels `bug` + `scope:*` (list in `## Issue 設定` of the project `CLAUDE.md`).

---

```markdown
## 現象

- 重現條件：
- 預期結果：
- 實際結果：

相關需求：#<編號>（沒有則省略此行）

## 規格變更

- [<功能>.md](<連結>)
  - 新增／修改／移除：<條目>

（B4 確認規格需要修改時才加入此段，否則省略）

## 步驟

- [ ] B1 描述
- [ ] B2 重現
- [ ] B3 找出原因
- [ ] B4 修正方案（需確認）
- [ ] B5 修正與驗證（需確認）
```

## Marks

| Mark | Meaning |
|---|---|
| `（需確認）` | the step delivers output for the user to check; tick only after they confirm |
| `needs-confirmation` label | output delivered, waiting for the user's check; once confirmed remove the label and tick |
| `- [x]` | done; **only means the user confirmed** |

Steps run in order; the next starts only after the previous is ticked. While the bug issue has open discussion issues, don't tick the current step or start the next, except steps the user says can go first.
