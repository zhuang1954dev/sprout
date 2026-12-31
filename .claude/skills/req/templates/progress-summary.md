# Progress summary

Shown when `/req` runs without arguments and requirement issues are open; one block per requirement issue. Text after `←` explains when to show the line and is not printed.

---

```
進行中的需求：#<編號> <需求標題>
待討論：#<編號> <議題>               ← 有開啟中的討論 issue 才顯示，一個一行
討論子對話：<連結>（還有 N 件事等你決定）   ← 已有討論子對話才顯示
進度：<已關閉 task 數> / <task 總數>       ← 不計入討論 issue；還沒有 task 時顯示「尚未拆解 task」
目前批次：<milestone 名稱>（<已關閉數> / <總數>）
等待核對：#<編號> <task 標題>         ← 有 needs-confirmation 的 sub-issue 才顯示此行
下一個：#<編號> <task 標題>           ← 依 SKILL.md 第七步選出的 task；批次 task 都已 commit 時改為「開批次 PR」
規格變更：見需求 issue

交接備註：                          ← 需求 issue 有交接留言才顯示
- <備註內容>
```

Closing prompt (pick one):

- Open discussion issues (except those created by reviews, see `.claude/skills/req/references/subsession.md`): `輸入「繼續」討論 #<編號>。全部討論完才開始執行；要先做某個 task 時，請指定編號。` With a discussion sub-session: `請到討論子對話決定：<連結>。要先做某個 task 時，請指定編號。`
- Task waiting for a check: `#<編號> 正在等待你核對產出。確認後輸入「確認」，需要修改請直接說明。`
- No task waiting for a check: `輸入「繼續」執行 #<編號>。`
- Several requirements in progress: list every summary, then ask 「要繼續哪一個需求？」
