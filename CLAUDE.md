# Sprout

Personal web mind-map tool; every feature works in desktop and mobile browsers.

Tasks are tracked in GitHub Issues; rules: [issue-workflow.md](.claude/skills/req/references/issue-workflow.md)

## 核心原則

- Build modular, maintainable, reusable code.
- UX first: when planning, offering options or implementing, compare what the user actually experiences (number of taps, covered content, re-typing, whether mobile can do the same) before choosing.
- "Same as now" or "simpler to implement" alone is never a reason to recommend something. E.g. whether switching canvas clears the search: compare the extra steps each way; don't recommend clearing because it clears today.
- When keys conflict, the most recently opened layer wins: a key that could act in several places acts only in the last one opened; after it closes, the key goes back to the previous one. E.g. with a node selected and 「⋯」 open, arrow keys move inside 「⋯」 and only move between nodes after it closes. Esc likewise closes the most recently opened layer first, one layer per press. E.g. with the tag menu open during search, the first Esc closes the menu and keeps the keyword, the second ends the search.
- When a feature can't be used in the current state, ask: can the user do something that makes it usable?
  - Yes: keep the button, grey it out, and on press (shortcuts included) show a toast saying why and what to do. E.g. 「放大」 while the edit panel is beside the node: 「面板在節點旁邊時不能放大，請先按「編輯方式」換到其他位置」. A shortcut without a button only shows the toast.
  - No: don't show it. E.g. 「放大」 on mobile, where the panel always fills the screen; 「圖片」 while editing a relation line, whose label can't store images.
- Keep global and per-canvas settings separate: what is set in 「設定」 is global (every file and canvas); what is set on the canvas applies to that canvas only. In general, every setting offered on the canvas also has a global one in 「設定」. When they differ, the canvas setting wins; a canvas that was never changed follows the global one. E.g. with 「節點置中」 locked in 「設定」, unlocking it at the bottom left of canvas 2 affects only canvas 2; unlocking it in 「設定」 later changes canvas 1, while canvas 2 keeps its own setting.

## 技術選型

- React + TypeScript + Vite; tests: Vitest
- Math: KaTeX (LaTeX syntax)
- Storage: browser IndexedDB
- Styling: Tailwind CSS v4 ([ADR 0001](docs/adr/0001-tailwind-css.md))

## 目錄結構

- `src/core/`: mind-map data model, node operations, layout (pure logic, no React, unit tests required)
- `src/components/`: React UI components
- `src/store/`: app state and undo/redo
- `src/storage/`: data access layer
- `src/export/`: import/export (JSON, Markdown)
- `src/modules/`: modules reusable by other tools (none at present)
- `vendor/`: packed modules that moved to their own repo; never edit the contents ([ADR 0017](docs/adr/0017-vendored-module-package.md))
- `docs/specs/`: feature specs, one per feature, current behaviour only (format: `.claude/skills/req/templates/spec.md`)
- `docs/adr/`: architecture decisions (format and triggers: `.claude/skills/req/templates/adr.md` and 「專案專屬（不同步）」 below)

## 開發規範

- All data access goes through the `src/storage/` interface; components never call IndexedDB directly (cloud sync will only swap the implementation).
- Nodes and files have a unique ID and an updated-at timestamp (for future sync).
- Every operation that changes a mind map goes through the store so undo/redo covers it.
- UI text is Traditional Chinese.
- Messages use toast, never `window.alert`.
- Every feature supports both mouse/keyboard and touch.
- Space never means "add" in any feature (use Enter or a button).
- Every feature can have a shortcut: register new actions in `SHORTCUTS` in `src/core/shortcuts.ts` (context, name, default key) and update the default-key table in `docs/specs/shortcuts.md` (a test compares them and fails on mismatch). Users can customise them. Give a default key only when a common software convention exists and it doesn't clash with browser-reserved keys; otherwise 「無」. Fixed-key exceptions: 「不包含」 in `docs/specs/shortcuts.md`.
- Users can customise shortcuts, so conversations, specs and designs refer to a shortcut by its action name (as in the default-key table of `docs/specs/shortcuts.md`), never by key; default keys appear only in that table. E.g. write 「按『增加縮排』快捷鍵」, not 「按 Tab」. Fixed keys that can't be customised (e.g. Esc) are written as the key name.
- Colours, radii and spacing use the `@theme` tokens in `src/index.css`; no hard-coded values in components ([ADR 0001](docs/adr/0001-tailwind-css.md)).
- Icons are inline SVG; no icon packages.
- Features reusable by other tools are built as modules. Read [docs/module-workflow.md](docs/module-workflow.md) before planning a new feature or changing `src/modules/` or `vendor/`.

## Commit 規範

- Format: `<type>(<scope>): <subject>`, scope optional, subject at most 72 characters
- Allowed types: init, feat, fix, refactor, perf, docs, test, build, ci, chore, revert

## Issue 設定

- scope labels:
  - `scope:core`: data model and layout (`src/core/`)
  - `scope:components`: React components (`src/components/`)
  - `scope:store`: app state and undo/redo (`src/store/`)
  - `scope:storage`: local data access (`src/storage/`)
  - `scope:export`: import/export (`src/export/`)
  - `scope:sync`: cross-device sync (`src/sync/`)
  - `scope:modules`: reusable modules (`src/modules/`, `vendor/`)

## req 設定

- 模組規範：停用
- 定版：否
  - 否: ignore old data and compatibility (no migration, no support for old formats)
  - 是: before changing a data format or storage method, ask whether old data or compatibility must be kept; include it only once confirmed

## 專案專屬（不同步）

This section applies to this project only and is not synced to `claude-config`.

- To save tokens, `.claude/rules/` holds only the condensed `global-rules.md`, and rules and skills are written in English. When running `/sync-config`, do not overwrite existing `rules/`, `skills/` or `hooks/guard-github.mjs`, and do not add `rules/issue-workflow.md` or `rules/report-style.md`; list the differences and let the user decide. `/push-config` likewise: point out the language and layout differences first.

### ADR 觸發條件

- Data format change: types in `src/core/model.ts`, IndexedDB database name or structure, Firestore paths or document structure
- Sync or merge rule change: `src/sync/`, `src/core/mergeFile.ts`

### UI 驗收條件

- 桌面與手機皆可操作
