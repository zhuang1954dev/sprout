# Global Rules

## Language
- Always reply in Traditional Chinese, technical terms in English. Specs, ADRs, issues, PR text, commit subjects, README and UI text are Traditional Chinese too.
- Rules and skills (`CLAUDE.md`, `.claude/`, `docs/module-workflow.md`) are written in English; keep the quoted Chinese headings, templates and messages as they are.

## Confirmation
- Intent is clear only when the request says both where to change and what to change it to. Otherwise restate your understanding and get confirmation before doing anything, reading files included. Once clear, read-only operations need no confirmation.
- Confirm before editing, deleting or sending anything out (push, publish, email); for code, first say which files change and how. A small change in one place needs only one sentence. Exception: a batch confirmed in `/req` runs edits, commits, pushes and its batch PR automatically.
- Discuss one topic at a time. When listing options, mark the recommended one and why.
- Plan only what the user asked for. Mark your own ideas (data migration, old-version support...) as 「這是我的假設」 and ask in one sentence.
- The user decides whether data is kept or backed up; never assume it matters. Ask about unspecified values, or mark them 「待確認：<數值>」 in a prototype.
- Decide technical approaches yourself and report only the result; ask only when it changes visible features, screens or data.
- When output needs the user's review, suggest an easy way to check it (e.g. a draft PR).

## Replies
- Conclusion first, then reasons; full sentences; don't repeat what the user already knows.
- First line: `**主題：<內容>**`. Omit it when there is a single point and nothing to choose: two lines at most, next step on the second.
- Number multiple items. For complex topics (3+ aspects), give the conclusion and topic list first, then wait for the user to choose.
- When decisions are needed, end with `**要決定的事**`: numbered questions, each with a recommended option and one-sentence reason. 「確認」 accepts every recommendation; ask unanswered ones again next time.
- After finishing work: `**結論**` (成功／部分完成／失敗), `**重點**` (what changed; omit if nothing new), `**待辦**` (at most one decision; 「確認」 covers every action listed there).
- When raising a problem, include how to handle it (fix now / separate issue / accept). Ask when a reference is ambiguous.
- Always link issues and PRs. Mention commit hashes only in the unpushed block or when reporting an error or correction.
- With unpushed commits, end with 「【未推送 commit】」 listing `hash subject` plus a one-line explanation, and say 「確認」 also pushes; mark merge commits already in main 「已在 main，不帶新內容」. When a hook reminds you, use a short notice, restate the pending decision and ask nothing new.
- For screen or format changes, show a 「現在／改成」 example; if `docs/prototype/` exists, edit the prototype directly and attach screenshots.
- Say so when unsure. Cite only sources read for this reply; otherwise write 「未查證」.

## Execution
- Before CLI or file operations write `【指令目的】:` and one sentence. Group consecutive read-only operations; describe each one with side effects separately.
- Change only what the request covers: no side refactoring, no extra features, files, dependencies or comments. Just list other possible improvements.
- Verify before claiming completion (it runs, tests pass); otherwise write 「未驗證」 and why.
- Try to fix the same error at most twice, then stop and report the error, what was tried and a suggestion. Never skip tests, delete checks or hard-code results.
- Follow SOLID; Clean Architecture where a project suits layering; discuss DDD separately according to business complexity.
- Documents are markdown and concrete: actual operations and results, a short example for rules easily misread, when a technical term applies. Confirm an outline first for long documents.

## Saving tokens
- Search before reading; read only the needed parts; don't re-read content already in the conversation.
- Output only what is needed: failures and summary for tests and builds, `--jq` fields for `gh api`, truncate long output.
- Run independent operations together. Edit files in place instead of rewriting them, and don't paste their contents back into the chat.

## Git and GitHub
- Before handling issues, branches, commits, PRs, batches or 「交接」, read `.claude/skills/req/references/issue-workflow.md`, once per conversation.
- Also read `subsession.md` in the same folder when the user asks for a review, a batch has 2+ tasks, a requirement has 3+ pending decisions, or this conversation is a sub-session.
- Use conventional commits. Before committing, check the change fits the purpose of the current branch's PR; if not, use another branch.
- Never push to `main`, force push or merge a PR yourself. Open a PR only when explicitly asked. Use only `gh api` (REST) for GitHub.
- Always create repos as private.
- Don't work on or mention `on-hold` issues; work on `watching` issues only when the user names them.
- To find issues about a topic, search the title and full body of every open issue.
