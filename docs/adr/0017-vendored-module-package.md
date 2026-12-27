# 0017 獨立模組以打包檔引用

- 狀態：已採用
- 日期：2026-12-27
- 相關：#493、#494、#495、#496、#497

## 背景

Markdown 模組（ADR 0016）要給使用者的其他工具使用，搬到 private repo `zhuang1954dev/markdown`（#493）。搬出後 Sprout 要能取得模組，例如 GitHub Actions 執行 `npm ci` 時取不到模組，部署就會失敗（#494）。

## 選項

- 發佈方式（#494）：A 打包成 `.tgz` 放進 Sprout 的 repo；B 以 git tag 引用新 repo；C GitHub Packages；D git submodule
- 版本號（#495）：A 語意化版本；B 日期版本
- 名稱（#496）：A `markdown`；B 另取名稱
- git 歷史（#497）：A 保留；B 以一個 commit 開始

## 決定

- 打包檔放進 `vendor/`，`package.json` 以 `file:` 引用；部署、本機、Claude 雲端環境都不需要 token（#494）
- 語意化版本，從 `0.1.0` 開始，看版本號就知道更新時要不要檢查呼叫端（#495）
- repo 為 `zhuang1954dev/markdown`，套件名稱為 `@zhuang1954dev/markdown`（#496）
- 保留 git 歷史，可以查到每一行的修改原因（#497）

## 後果

- 更新模組時要重新打包並替換 `vendor/` 的檔案，步驟見 `module-workflow.md` §7
- Sprout 是 public repo，放進 `vendor/` 的版本會公開；新 repo 設為 private 只影響沒有放進來的修改
- `src/modules/` 目前沒有模組，邊界檢查測試一併移除，建立下一個模組時加回
