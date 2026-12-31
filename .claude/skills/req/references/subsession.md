# Sub-session development and reviews

"Main session": the conversation where the user started the requirement. "Sub-session": a separate cloud session the main session creates (`create_session`); it appears in the user's conversation list.

## When and who

- When: the main session creates a sub-session for each batch with 2+ tasks, one per batch. The following are developed and fixed in the current conversation, and only "Discussion sub-session", "Reviews" and "Batch order" apply to them: batches with 1 task, the `/req` simple flow, `/bugfix`, and environments without `create_session` (e.g. local CLI).
- Confirmation: batches to be developed by a sub-session are marked in the issue confirmation list and confirmed with it; then create the development sub-session without asking again. The discussion sub-session is created directly when 3+ decisions are pending, also without asking. Never create the others on your own: review waits for the user's request; fix waits for the user to name issues or directly ask for changes.
- Roles:

  | Session | Created | Does | Doesn't |
  |---|---|---|---|
  | Main | — | creates sub-sessions, tracks progress, reports to the user, relays the user's decisions | change code; create issues for a review sub-session; ask the user when a discussion sub-session exists |
  | Discussion | when one requirement has 3+ pending decisions at once | everything needing the user's confirmation or discussion | change code; create other sub-sessions |
  | Development | automatically when the batch starts | the batch's implementation, verification and PR | handle issues created by reviews |
  | Review | when the user asks | one kind of review, and creates issues | fix |
  | Fix | after the user's instruction | issues the user named, plus changes the user asks for directly once the batch PR is open | handle issues the user didn't name |

- When the user asks the main session directly for visual detail changes (`issue-workflow.md` §3), it doesn't do them itself: before the batch PR is open pass them to the development sub-session, afterwards to a fix sub-session.
- Instructions: when creating a sub-session, state the authorised scope, issues and rules to read first, and completion criteria. Development and fix also get the starting branch and shared components to reuse; review also gets the PR or branch to review.
- Splitting: if a development sub-session finds one conversation is not enough, it explains why, then creates sub-sessions to share the tasks without waiting for a reply.
- Only one session changes a branch at a time (development and fix alike): hand over only after the previous one has pushed and reported completion.
- Questions: when a development, fix or review sub-session needs a decision, it creates a discussion issue (`issue-workflow.md` §4) and notifies the main session instead of asking the user, and does unaffected parts meanwhile. The discussion sub-session asks the user if there is one; otherwise the main session asks and writes the conclusion in the issue. The main session then tells the asking sub-session to continue.
- Reporting: sub-sessions notify the main session when done; the main session reports to the user.

## Discussion sub-session

- Created by the main session when one requirement has 3+ pending decisions at once; one per requirement, ending when the requirement closes. With fewer than 3, or without `create_session`, the main session asks. Once created, keep using it even when fewer than 3 remain. E.g. 4 discussion issues after scanning: create it; only 2: discuss in the main session.
- Pending decisions include open discussion issues and anything in the flow needing confirmation, e.g. spec changes, the issue list, review after fixes.
- With a discussion sub-session:
  1. The main session sends it the pending decisions with issue links or the full content to confirm. Every "ask the user" or "wait for confirmation" step here and in `/req` is asked by it instead.
  2. It raises one item at a time. Once decided, it writes the conclusion in the discussion issue, updates affected issue bodies and closes it (if the conclusion needs code changes, close only after the fix, see "Reviews"), then sends the main session the conclusion, the user's exact words and the question asked. Confirmations without a discussion issue (e.g. the issue list) are only sent to the main session.
  3. The main session passes the conclusion to the relevant sub-sessions or creates the needed one.
- Main session reports include the discussion sub-session's link and how many decisions are waiting.
- If the user gives instructions directly in the main session, follow them without redirecting the user. If that settles a pending decision, the main session writes the conclusion in the discussion issue and tells the discussion sub-session not to ask. Pass it on only when the instruction is unclear and needs confirming.
- The user still merges PRs; the discussion sub-session doesn't.

## Flow of each batch

1. The development sub-session finishes the tasks, opens the batch PR and notifies the main session, which reports to the user.
2. When "Batch order" allows the next batch, the main session creates its development sub-session.
3. If the user asks for a review, follow "Reviews"; otherwise skip.
4. When the user names issues to handle or directly asks for changes, the main session creates a fix sub-session; other issues stay open.
5. The fix sub-session fixes, verifies, commits and pushes on the batch branch, adds a `Closes #<number>` line per fixed issue to the batch PR body, adds `needs-confirmation` to the issues, and notifies the main session. The user's instruction covers all of this; don't confirm each step. If the batch PR is already merged, use a new branch and PR from `main` (`issue-workflow.md` §5).
6. The main session tells the sub-sessions now in charge of later batches' branches to merge the fix into theirs, batch by batch in order.
7. After the user checks the fix, the main session removes `needs-confirmation` and ticks the issue's checkboxes.

## Reviews

Three kinds, all only when the user asks; the main session never creates review sub-sessions on its own. E.g. when the third batch's PR opens, only report it; create the 檢查 sub-session when the user says 「檢查第三批」.

| Review | Scope | How |
|---|---|---|
| 檢查 | one batch PR | operate the real UI at desktop and mobile sizes, compare item by item with the prototype, acceptance criteria and discussion conclusions; find wrong work, bugs, omissions and things decided without confirmation; don't review code style |
| code review | one batch PR | run `/batch-code-review` on the diff; don't operate the UI |
| 安全性檢查 | whole codebase | run `/security-audit` |

Common rules:

- Each kind of review of each batch uses a new sub-session; several may run at the same time, also alongside the next batch's development. Without `create_session`, run it in the current conversation.
- If the user didn't say which PR or branch and the conversation doesn't settle it, ask before creating the review sub-session.
- Review only, no fixing. When done, the sub-session creates the issues itself without confirmation from the main session or the user, then sends the issue list and a summary to the main session, which reports to the user. Fixes wait for the user and follow "Flow of each batch" steps 4–7 (for batches not developed by a sub-session, fix in the current conversation). Problems already in `main` get their own branch and PR per `issue-workflow.md` §5.
- 安全性檢查 also sends the report to the main session; the report file is written only after the user confirms, on the main session's notice.

Creating issues:

- Search for duplicates first and don't create them again. Creating issues never stops development.
- Types:

  | Found | Issue |
  |---|---|
  | wrong work, bug, omission | bug issue, body per `/bugfix`'s `issue-body.md` |
  | structural improvement | `enhancement` + `scope:*`, task issue body |
  | security problem | title, body and label per "Recording" in `/security-audit`; for secrets give only location and type, never the value |
  | decided without confirmation, or anything else the user must decide | discussion issue |

- Bug, `enhancement` and security issues from a batch PR review include 「相關需求：#<編號>」 and 「來源：PR #<編號> 的檢查」 (or 「code review」) in the body and are not added as sub-issues, so `/req` won't run them before the user says so.
- Discussion issues go under the requirement issue, and the first line of 「影響」 is 「來源：PR #<編號> 的檢查，不暫停開發」 (or 「code review」). Once decided, write the conclusion in the issue; if it needs code changes, a fix sub-session does them and the issue closes afterwards.
- A fix sub-session does B2–B5 of a bug issue in one go. If the fix changes a feature spec, or several approaches differ visibly to the user, follow "Questions" first. Checkboxes are still ticked only after the user's check.

## Batch order

- Batches run in order, normally starting the next only after the previous PR is merged. When the user says 「全部批次完成後才合併」:
  - Once the previous PR is open, branch the next batch from the previous batch's branch and use that branch as the PR base. E.g. create the third batch's branch from `claude/milestone-89-style-and-tags`.
  - When all are done, merge in batch order; after each merge, change the next PR's base to `main`.
- Merge to `main` only after every issue the user named is fixed. Not having run a review doesn't block merging.
- No session ever merges a PR itself.
