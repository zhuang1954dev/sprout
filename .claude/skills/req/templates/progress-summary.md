# Progress summary

Shown when `/req` runs without arguments and requirement issues are open; one block per requirement issue. Text after `←` explains when to show the line and is not printed.

---

```
進行中的需求：#<編號> <需求標題>
進度：<已勾選 task 數> / <task 總數>       ← 還沒有 task 時顯示「尚未拆解 task」
目前批次：<第幾批：目標>（<已勾選數> / <總數>）
待決定：<議題>                       ← 有才顯示，一個一行
等待核對：<task，或 PR 連結>           ← 有 needs-confirmation 才顯示
下一個：<task>                       ← 批次 task 都已 commit 時改為「開批次 PR」

交接備註：                          ← issue 有交接留言才顯示
- <備註內容>
```

Closing prompt (pick one):

- 「待決定」 has items: `輸入「繼續」討論：<第一個議題>。全部決定後才開始執行；要先做某個 task 時，請直接指定。`
- Waiting for a check: `正在等待你核對產出。確認後輸入「確認」，需要修改請直接說明。`
- Otherwise: `輸入「繼續」執行：<task>。`
- Several requirements in progress: list every summary, then ask 「要繼續哪一個需求？」
