---
name: security-audit
description: 'Security review of the whole codebase against a 31-item checklist, producing a graded report. Review only, never changes code. Use when the user asks for a security review or audit, or to find vulnerabilities (安全性檢查、安全稽核、找安全漏洞).'
---

# Code security review

## Scope (hard rules)

1. **Security only**: results contain only risks an attacker or malicious input can exploit. Never output reliability bugs, performance problems or design advice, not even separately.
2. **Review only**: no fix plans, no code changes. Each finding may carry a one-sentence suggested fix for reference.
3. **Grade by exploitability**: whether an attacker can exploit it, the conditions and the impact, not "likelihood of actual loss".
4. **Evidence required**: a finding needs a concrete trigger input and code path (file:line), with impact tested or directly certain from the code; otherwise it can only go under 「無法驗證」. Exceptions and additions:
   - Missing-defence items (e.g. CSP, supply chain pinning) have no trigger input; use evidence from config or code (file:line) instead and write 「無（缺少防線）」 as 「觸發輸入」.
   - With a trigger input and code path but impact neither tested nor certain from the code: 「無法驗證」, reason 「影響未實測」.
5. **Skip nothing**: each of the 31 items goes into exactly one of 「發現」「已檢查通過」「不適用」「無法驗證」, and checklist items across these four total exactly 31. Risks outside the list go in 「清單外發現」, counted separately.
6. **Mask all secrets**: never show a secret's value in reports, replies or issues; give only location (file:line or commit) and type.
7. **Don't judge risk acceptance**: never suggest or decide to accept or postpone a risk; list the decision under 「需人工審查」.

## Severity

- **嚴重**: remote code execution, system control or mass data leak with no user interaction
- **高**: impersonating users, unauthorised access to others' data, or running arbitrary script with little user interaction
- **中**: data leak or tampering under limited conditions, privacy leak, or one missing layer of defence
- **低**: only local denial of service, or exploitable only together with another vulnerability

Levels in the table are the typical maximum for that kind and set the review order; grade actual findings by the definitions above. Resource exhaustion and ReDoS on the server side (affecting all users) rise to 「高」.

## Checklist (in severity order; check in order)

| Level | Item | Look for | Pass condition | Applies when |
|---|---|---|---|---|
| 嚴重 | 指令注入 | `exec`, `spawn`, `system`, shell string concatenation | no shell, arguments passed as an array | backend or CLI |
| 嚴重 | SQL、NoSQL 注入 | concatenated queries | parameterised queries everywhere | database |
| 嚴重 | 程式碼執行 | `eval`, `new Function`, string `setTimeout` | unused, or arguments contain no external input | always |
| 嚴重 | 不安全的反序列化 | `pickle`, `yaml.load`, Java native serialisation | only safe parsers, with schema validation | external data is deserialised |
| 嚴重 | Secrets 外洩 | keys in source, config, git history, frontend bundle | no keys found | always |
| 嚴重 | 認證缺陷 | login, password storage, token validation | passwords hashed with bcrypt or argon2; token signature and expiry checked | login |
| 高 | 授權與越權存取（IDOR） | every entry that accesses resources | server checks the requester owns the resource | multi-user |
| 高 | SSRF | server requests to user-supplied URLs | host allowlist, internal IPs blocked | backend |
| 高 | 路徑穿越 | file paths from external input, unzipping | normalised path confirmed inside the allowed directory | file system access |
| 高 | HTML 注入（XSS） | `innerHTML`, `dangerouslySetInnerHTML`, `outerHTML`, `insertAdjacentHTML`, `document.write` | inserted values escaped or from a trusted renderer | web UI |
| 高 | URL scheme 注入 | `href`, `src`, `window.open`, `location` | scheme allowlist, no `javascript:`; new windows use `noopener` | web UI |
| 高 | 檔案上傳 | type, size and location of uploads | type allowlist; stored where it can't execute | uploads |
| 高 | CSRF | state-changing requests | CSRF token, or `SameSite` cookies | cookie authentication |
| 高 | 供應鏈 | known vulnerabilities, lockfile, CI actions, dependency confusion | no vulnerability of high or above; lockfile committed; actions pinned by SHA | always |
| 中 | Prototype pollution | external JSON keys used to merge or set properties | `__proto__`, `constructor`, `prototype` not allowed as keys | JavaScript |
| 中 | 結構驗證 | schema validation of external data | type and range checked for every field | always |
| 中 | 樣式注入 | inline style, CSS string concatenation | external style values pass an allowlist | web UI |
| 中 | CORS | `Access-Control-Allow-Origin` | not `*` with credentials; origin allowlist | API |
| 中 | Session 與 cookie | cookie attributes, session expiry | `HttpOnly`, `Secure`, `SameSite` set; sessions expire | sessions |
| 中 | 加密與亂數 | home-made crypto, `Math.random` for security | standard libraries; CSPRNG for security | crypto or tokens |
| 中 | 儲存隔離 | shared origin, sensitive data in plain text | own origin; sensitive data encrypted | web UI |
| 中 | 開放式重導 | redirect target from external parameters | target allowlist | redirects |
| 中 | 敏感資料外洩 | error messages, logs, URL parameters | no secrets, personal data or stack traces | always |
| 中 | CSP 與 clickjacking | CSP, `frame-ancestors` | both set | web UI |
| 中 | 第三方 script | scripts from external CDNs | SRI present | web UI |
| 中 | Service Worker | cache strategy, update mechanism | sensitive responses not cached; has an update mechanism | Service Worker |
| 低 | 競態條件（TOCTOU） | check-then-use flows | check and use are atomic | concurrency |
| 低 | Blob 與 MIME | `createObjectURL`, data URLs | MIME allowlist, or used only where content can't execute (e.g. `<img>`) | web UI |
| 低 | 資源耗盡 | recursion depth, array length, file size, numeric range | all external input has limits | always |
| 低 | ReDoS | regex on external input | no nested quantifiers, or input length limited | always |
| 低 | Rate limiting | login, API endpoints | request limits present | backend |

## Steps

1. List every external input entry (file import, clipboard, drag and drop, URL parameters, `postMessage`, network responses, HTTP requests) and trace each to where it is finally used.
2. Check items in order; decide applicability first and record inapplicable ones under 「不適用」 with the reason.
3. Apply rule 4 to each suspected problem; those that fail go under 「無法驗證」.
4. Suspected risks outside the list (e.g. business logic flaws) also need a trigger input and code path for 「清單外發現」; otherwise 「無法驗證」 marked 「清單外」.
5. Collect the following under 「需人工審查」, each stating what a person must confirm:
   - 嚴重 or 高 findings: reproduce to confirm exploitability
   - 「無法驗證」 items: confirm in the real environment
   - Findings outside the list and business logic: check against requirements whether it is a flaw
   - Authentication, authorisation and crypto findings: design review by a specialist
   - Secrets found: revoke and replace the key, clean git history
   - All findings: decide to fix, postpone or accept
6. Produce the report in the format below; 「審查限制」 is mandatory.

## Report format

```markdown
# 安全審查報告：<專案名稱>

## 結論
- 發現：嚴重 N／高 N／中 N／低 N
- 最優先處理：<等級最高的一項>

## 發現（依等級排序，同等級依利用條件由低到高）
### [等級] <項目名稱>：<一句話描述>
- 原因：<1～3 句：會發生什麼事、為什麼；不用術語，非用不可時當場解釋>
- 觸發輸入：<具體的惡意輸入或操作>
- 程式路徑：<file:line> → <file:line>
- 影響：<攻擊者能得到什麼>
- 利用條件：<需要什麼前提>
- 建議修正：<一句話，僅供參考，不實作>

## 清單外發現（格式同「發現」）
### [等級] <風險名稱>：<一句話描述>
- 原因／觸發輸入／程式路徑／影響／利用條件／建議修正

## 已檢查通過
- <項目名稱>：<通過依據，一句話>

## 不適用
- <項目名稱>：<不適用理由，一句話>

## 無法驗證
- <項目名稱>（清單外者標註「清單外」）：<原因>

## 需人工審查
- <項目名稱>：<人要確認什麼>

## 審查限制
本次為 AI 靜態程式碼審查，未涵蓋：
- 執行期與部署環境設定（實際 header、伺服器與雲端權限）
- 需實際執行才會出現的問題（動態測試、滲透測試）
- 需理解需求才能判斷的業務邏輯
- 跨多個元件串接的攻擊鏈
- <本次其他未涵蓋的範圍>
```

## Recording

1. When done, first reply with the 「結論」「發現」「清單外發現」「需人工審查」 lists and the report path `docs/security/<YYYY-MM-DD>-audit.md`.
2. Write the report file only once the user confirms.
3. GitHub issue: when the user runs this skill directly, only if they explicitly ask, showing the draft and waiting for confirmation first; in a review sub-session, create it right after the review without a draft, reply with item 1 there, and send the main session the `[完成]` notice (`.claude/skills/req/references/subsession.md` "Report formats"). Format:
   - One audit = one issue with every item of 「發現」 and 「清單外發現」. Search existing issues first and link duplicates instead of repeating them. Nothing found: no issue
   - Title: `【安全】安全性檢查結果（<YYYY-MM-DD>）`; use the existing `bug` label, don't add labels
   - Body: one checkbox per finding, sorted by level: `- [ ] <序號>. [等級] <項目名稱>：<一句話描述>`, followed by 原因、觸發輸入、程式路徑、影響、利用條件、建議修正 as sub-items; for 低 findings, only 程式路徑 and one sentence. Then 「待決定」 if any
   - Fixing follows "Handling the results" in `.claude/skills/req/references/subsession.md`
4. Commit and push are not part of this skill; confirm separately under the project rules.
