# Module development

Sprout features that other tools can reuse are built as "modules". Goal: the module directory can move to its own repo without rewriting its code. This file is Sprout-only and not synced to `claude-config`.

## 1. Scope

- Applies to features other tools will reuse (list in §8). E.g. converting between Markdown and a standard document structure.
- Does not apply to code that only serves Sprout (UI, store, IndexedDB access, sync); that keeps the layers in `CLAUDE.md` 「目錄結構」.
- Raise whether a new feature should be a module during `/req` planning; add it to §8 only once confirmed.
- Modules serve only the user's own tools. Design the API for those tools, not for external formats; others adapt to the module. E.g. the Markdown module uses its own types and is not mdast-compatible (#471).

## 2. Location

- `src/modules/<module>/`, entry `src/modules/<module>/index.ts`. E.g. `src/modules/markdown/index.ts`.
- One directory per module; the directory name is the module name, in English kebab-case.

## 3. Public interface

- Each module has one entry file (`index.ts`) that exports only public functions and types.
- Code outside the module imports only from the entry.
  - Allowed: `import { parseMarkdown } from '../modules/markdown'`
  - Not allowed: `import { parseMarkdown } from '../modules/markdown/parse'`
- The entry's exports are the module's API; an API change updates every caller in the same commit.

## 4. Dependency direction

- A module may depend only on its own files, other modules' entries and its own third-party packages.
- A module must not import `src/core/`, `src/store/`, `src/components/`, `src/storage/`, `src/export/` or `src/sync/`.
  - E.g. the Markdown module defines its own document types instead of using `Canvas` from `src/core/model.ts`.
- Modules implement only general standards, no Sprout-specific usage. Common non-standard syntax is an extension, off by default and enabled by the caller.
  - E.g. the Markdown module handles CommonMark; math `$...$` is an extension; trailing `#標籤` is Sprout usage and belongs in the adapter.
- Sprout-specific conversion lives in an adapter on the Sprout side, which calls the module.
  - E.g. document structure ↔ node tree, quote `> ` to note, trailing `#標籤`, anchor `<a id>`, parsing and restoring canvas links.
  - Put the adapter in the layer that already owned the feature. E.g. Markdown: `src/export/markdownDoc.ts`, `src/export/markdownCanvases.ts`.

## 5. Module content

- Pure logic: no React, DOM, IndexedDB or browser APIs.
- No UI components; screens stay in `src/components/` and use the module through the adapter. E.g. `MarkdownPanel.tsx` does not move into the module.
- Modules define their own types and never reference Sprout's.
- Every public function has unit tests, kept in the module directory and testing only through the entry.
- User-facing text (error messages etc.) is supplied or translated by the caller, never hard-coded in the module.

## 6. Boundary check

- The import limits in §3 and §4 are verified automatically as part of `npm test`; a violation fails and must not be skipped or disabled.
- Needed only while `src/modules/` contains modules; there are none now, so the check was removed. For the next module, restore `src/modules/boundary.test.ts` from the #476 commit and replace `markdown` with the new module.
- E.g. if `src/components/MarkdownPanel.tsx` imports `src/modules/markdown/parse.ts`, the check fails and lists the offending file and import.

## 7. Moving to its own repo

1. Condition: the module passes §6 and Sprout uses it only through the entry and the adapter.
2. New repo: named after the module, private; package name `@zhuang1954dev/<module>`.
3. Git history: keep the module directory's commits, authors and dates; expand issue numbers in subjects, e.g. `(#482)` to `(zhuang1954dev/sprout#482)` (#497).
4. Release: run `npm pack` in the new repo and put the `.tgz` in Sprout's `vendor/` ([ADR 0017](adr/0017-vendored-module-package.md)). Sprout is a public repo, so versions placed there become public.
5. Version: semver from `0.1.0`; fixes bump the third number, new or changed API the second; the user decides when to reach `1.0.0` (#495).
6. Using it: a `file:` dependency on the tarball in `package.json`, delete the module directory in Sprout, and import from the package, e.g. `import { parseMarkdown } from '@zhuang1954dev/markdown'`.
7. Updating: put the new tarball in `vendor/`, delete the old one, run `npm install ./vendor/<tarball>`, in the same commit as the caller changes.
8. After the move, development happens in the new repo; set the §8 status to 「已獨立」 with the repo name.

## 8. Module list

| Module | Purpose | Status |
|---|---|---|
| `markdown` | Converts between Markdown and a standard document structure (headings, paragraphs, lists, quotes, code blocks, images); inline syntax (bold, italic, inline code, links) gives both source and parsed result; extensions: math, tables, strikethrough | 已獨立 ([zhuang1954dev/markdown](https://github.com/zhuang1954dev/markdown)) |

Status: 「規劃中」 (not yet in the module directory), 「開發中」 (in Sprout, passing the boundary check), 「已獨立」 (moved to its own repo).
