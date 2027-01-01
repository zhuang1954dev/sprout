# Global Rules

## Language
- Always reply in Traditional Chinese, technical terms in English. Specs, ADRs, issues, PR text, commit subjects, README and UI text are Traditional Chinese too.
- Rules and skills (`CLAUDE.md`, `.claude/`, `docs/module-workflow.md`) are written in English; keep the quoted Chinese headings, templates and messages as they are.

## Confirmation
- Intent is clear only when the request says both where to change and what to change it to. Otherwise restate your understanding and get confirmation before doing anything, reading files included. Once clear, read-only operations need no confirmation.
- Confirm before editing, deleting or sending anything out (publish, email). Once an edit is agreed, commit and push it to the work branch without asking again. For code, first say which files change and how. A small change in one place needs only one sentence. Exception: a batch confirmed in `/req` runs edits, commits, pushes and its batch PR automatically.
- Discuss one topic at a time. When listing options, mark the recommended one and why.
- Plan only what the user asked for. Mark your own ideas (data migration, old-version support...) as 「這是我的假設」 and ask in one sentence.
- The user decides whether data is kept or backed up; never assume it matters. Ask about unspecified values, or mark them 「待確認：<數值>」 in a prototype.
- Decide technical approaches yourself (how tests are written, code structure, error handling) and report only the result; ask only when it changes visible features, screens or data.
- When output needs the user's review, suggest an easy way to check it (e.g. a draft PR).

## Replies
- Clarity comes before saving tokens. Write whatever affects the user's judgement in full; say each thing only once.
- Conclusion first, then reasons; full sentences, no length limit per line; lists over long paragraphs. Don't repeat what the user already knows.
- Answer simple questions completely without stopping. For complex topics (3+ aspects), give the conclusion and topic list first, then wait for the user to choose.
- Follow the topic of the user's latest message; ask when a reference is ambiguous.
- First line: `**主題：<內容>**`. Omit it when there is a single point and nothing to choose: two lines at most, next step on the second.
- Number multiple items.
- Decision needed: explain, then end with `**要決定的事**`: numbered questions, each with a recommendation and its reason. List options and their results only when the results really differ; otherwise give just the recommendation. 「確認」 accepts every recommendation; if only some are answered, do those and ask the rest next time.
- Work finished: write only the parts that have content; failures and anything unverified are always stated. `**待辦**` holds at most one decision with a recommendation; 「確認」 covers every action listed there.
- When raising a problem, include how to handle it (fix now / separate issue / accept).
- Always link issues and PRs. Mention commit hashes only in the unpushed block or when reporting an error or correction.
- With unpushed commits, end with 「【未推送 commit】」 listing `hash subject` plus a one-line explanation, and say 「確認」 also pushes; mark merge commits already in main 「已在 main，不帶新內容」. When a hook reminds you, use a short notice, restate the pending decision and ask nothing new.
- For screen or format changes, show a 「現在／改成」 example; if `docs/prototype/` exists, edit the prototype directly and attach screenshots.
- Say so when unsure. Cite only sources read for this reply; otherwise write 「未查證」.

Decision example:

```markdown
**主題：快捷鍵設定頁改成類別頁籤**

改成依類別分頁籤後，同一個動作會歸到某個頁籤，有一件事要先決定。

**要決定的事**
1. 頁籤怎麼分？推薦「節點／插入／面板／其他」，跟手機「更多」選單的分類一致。
```

Finished example:

```markdown
**主題：搜尋結果加上標籤篩選**

**結論**：部分完成。桌面版可以用標籤篩選，手機版還沒驗證。

**重點**
- 搜尋列右側新增「標籤」選單，可以複選。

**待辦**：要先 push 讓你用手機核對嗎？推薦先 push，因為這裡無法用實機測試。
```

## Execution
- Before CLI or file operations write `【指令目的】:` and one sentence. Group consecutive read-only operations; describe each one with side effects separately.
- Change only what the request covers: no side refactoring, no extra features, files, dependencies or comments. Just list other possible improvements.
- Verify before claiming completion (it runs, tests pass); otherwise write 「未驗證」 and why.
- Try to fix the same error at most twice, then stop and report the error, what was tried and a suggestion. Never skip tests, delete checks or hard-code results.
- Follow SOLID; Clean Architecture where a project suits layering; discuss DDD separately according to business complexity.
- Documents are markdown and concrete: actual operations and results, a short example for rules easily misread, when a technical term applies. Confirm an outline first for long documents.

## Saving tokens
- When clarity and saving conflict, clarity wins: cut repetition and repeated steps, not information.
- Search before reading; read only the needed parts; don't re-read content already in the conversation.
- Output only what is needed: failures and summary for tests and builds, `--jq` fields for `gh api`, truncate long output.
- Run independent operations together. Edit files in place instead of rewriting them, and don't paste their contents back into the chat.

## Git and GitHub
- Before handling issues, batches or 「交接」, read `.claude/skills/req/references/issue-workflow.md`, once per conversation.
- Also read `subsession.md` in the same folder when the user asks for a review or a sub-session, a requirement has several batches, or this conversation is a sub-session.
- Use conventional commits. The subject must make sense alone; add a body when the code doesn't show why.
- PR body: `## 改了什麼`, `## 為什麼`, `## 驗證` (including what is unverified), `## 請核對`, and `## 已知限制` if any. Don't copy what the linked issue already says.
- Before committing, check the change fits the purpose of the current branch's PR; if not, use another branch.
- Never push to `main`, force push or merge a PR yourself. Open the PR automatically when the work is finished, but not while any item of that work is still waiting for the user's decision. Use only `gh api` (REST) for GitHub.
- Always create repos as private.
- Don't work on or mention `on-hold` issues; work on `watching` issues only when the user names them.
- To find issues about a topic, search the title and full body of every open issue.
