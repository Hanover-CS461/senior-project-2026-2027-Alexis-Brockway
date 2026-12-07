# History — how the project got here

Archive for `AGENTS.md`. Nothing here is a current instruction; it is the record of
what was built, what was verified, and what went wrong on the way. **Newest first.**

Two rules for keeping this useful:

1. **This is where session narratives go.** When a day's work needs more than a line
   in `AGENTS.md`, it lands here (or in `STATUS.md`, which is the dated human log).
   `AGENTS.md` gets at most a one-line pointer, so the file an agent reads on every
   turn stays small.
2. **Keep the evidence.** "Verified 14/14 on the deployed URL" is worth keeping;
   "works now" is not.

---

## Dec 7, 2026 — "Failed to send a request to the Edge Function" was a function that did not exist

**Reported as:** pressing **Send** on the Letters tab answered *"Failed to send a request to
the Edge Function."* `AGENTS.md` §8 said the function had never been deployed, so the first
job was to confirm that from outside rather than believe the docs.

**Confirmed, twice, in different voices.** A `curl` POST to
`/functions/v1/send-letters` answered `404` with
`{"code":"NOT_FOUND","message":"Requested function was not found"}` and
`sb-error-code: NOT_FOUND`. The browser, meanwhile, reported a transport failure — because
the gateway's `404` answer to the *preflight* `OPTIONS` allowed
`authorization, x-client-info, apikey` but **not** `content-type`, so the real request was
never sent and there was no response for `describeInvokeError()` to read. That is why the
friendly "not switched on yet" text never appeared: the app was matching on `404` with a
`context`, and this failure has no context at all. Recorded in `gotchas.md` §9 with the
diagnostic order (POST → preflight → secrets).

**Deployed** with the one command that needs no `db:link` and no Docker:

```
SUPABASE_ACCESS_TOKEN=sbp_… npx supabase functions deploy send-letters \
  --project-ref qsynlsbltpnhzncpqerz --use-api
```

The token was a short-lived personal access token supplied for this session and passed
through the environment; it was never written to a file or to the repo.

**Proved from outside, each probe doing a different job:**

| Probe | Result |
|---|---|
| `POST` no token | `401` *Missing authorization header* (the function exists) |
| `POST` with the public anon key | `403` *"Only an active editor may send letters."* — `is_editor()` said no, in Postgres |
| `OPTIONS` preflight | `200`, `content-type` allowed (the browser path is open now) |
| `POST {"dryRun": true}` as the test Chief | **5 letters**, `sent: 0`, `failed: 0`, `skipped: 0` |
| `POST {}` (real send) | `503` *"Mail is not configured yet…"* — the key check runs before the queue is read, so this wrote nothing |

The five letters: three receipts (**"Luna"**, **"extra credit"**, **"extracredit"**), one
rejection (Luna) and one acceptance (extracredit). The live project had grown again —
**eleven** submissions now, two of them filed on Dec 7 at 11:53 UTC, one of which was
decided `Accepted` a minute later, which is where the newest letters came from. Nothing was
sent and nothing was written; every row is still `queued`.

**Fixed in the app the same session.** `describeInvokeError()` now returns a message naming
the likely cause when the failure carries no response (*"the likeliest cause is that it has
not been deployed yet"*) instead of repeating the client's network-sounding line back at
the editor. `lib/emailOutbox.test.ts` pins four shapes: no-response, `404` with a body, the
function's own `403`, and a successful answer. `npm test` **150 passed** (was 146),
`tsc -b` clean, lint exit 0 with the same warnings.

**Still missing, and it is one thing:** `RESEND_API_KEY` (and `FROM_EMAIL`, e.g.
`onboarding@resend.dev`). `secrets list` shows only the platform's own keys. Until that is
set, Send answers the `503` above; after it, one real receipt to the account holder's own
inbox is the honest proof, because Resend cannot write to a stranger until the club's DNS
carries SPF/DKIM.

---

## Dec 1, 2026 (night) — a chief cannot demote themselves, and the database now says so

Asked for as "a rule that you can't change your editorial status while logged in", and the
answer was already half there: `MemberManager.tsx` renders the role dropdown and the
Deactivate button with `disabled={isSelf}`. A screen rule. The policy behind it
(`"chief updates members"`) asks *"are you a chief editor?"* and never *which* member you
are editing, so one `PATCH /rest/v1/members?id=eq.<own row>` with `{"role":"reader"}` walked
straight around it — and that returns `200`.

**Why it is worth a migration rather than a shrug.** With zero **active** chief editors
nobody can approve a reader, assign a manuscript, or send a letter, and the bootstrap branch
of the join policy only promotes someone while `members` is **empty**. So a single
self-demotion cannot be undone from the app at all: it is SQL or nothing.

**A trigger rather than a tighter policy.** `with check (user_id <> auth.uid())` is one line
and would also stop a chief editing their **own genre-staff chips** — a label, not a
permission (decision 21) — which the Staff tab offers today. So
`20261201010000_member_self_change_guard.sql` adds a `before update` trigger that refuses a
changed `role` or `active` when `new.user_id = auth.uid()`, and raises a sentence instead of
`new row violates row-level security policy`: *"You cannot change your own role or deactivate
yourself. Another Chief Editor has to do it."* `auth.uid()` is null in the SQL editor and for
the service role, so the emergency lever still works — the recipe (`promote, then step down`)
is in `gotchas.md` §2. A same-value update is allowed, because `is distinct from` is false.

**The page changed with it.** Your own row shows the role as text with *"Your own role isn't
yours to change"* and *"Can't deactivate yourself"* instead of two greyed controls, which
read as a broken page rather than a rule. Asserted read-only in `authenticated.spec.ts`: the
*(you)* row has no `<select>` and no Deactivate button, every other row still does.

**The new spec failed its first run, for a reason already written down.** The dev server on
:5173 was serving a stale `MemberManager` module — the `/mnt/c` watcher trap in `AGENTS.md`
§3 — so the row still had its dropdown. Killing by port and letting Playwright boot its own
server turned it green. Worth the reminder: a browser test failing right after a UI edit is
usually the server, not the edit.

146 unit, 26 e2e (one new), lint and `tsc -b` clean. **The migration is not pasted yet**, so
until it is, the screen says no and a `PATCH` still says yes.

---

## Dec 1, 2026 (evening) — sign-in: what a box can and cannot check

Two questions, one afternoon: *"make sure it's a real email"* and *"so people can't hack
the site by putting whatever they want in those boxes."*

**The hacking half was already true, and it was worth proving rather than reassuring.**
The login page sends `{ email, password }` as JSON to PostgREST, which parameterizes
everything, so a quote in the email box is a character, not SQL. React prints text as
text — `dangerouslySetInnerHTML` appears zero times in `app/src`, and `templates.ts` builds
the decision letters as `text:` rather than `html:` — so a `<script>` in the name box is a
silly name. And behind all of it, RLS means a junk account is an *inactive reader* who can
read nothing (decision 19). What was actually missing was ordinary validation: no
`required`, no length cap, no format check beyond the browser's `type="email"`, and a
password policy of "six characters, no complexity".

**What shipped.** `lib/loginForm.ts` — Zod schemas used by `/login` and the reset form:
trimmed address that must look like one, name 1–100, password 8–72. The 72 ceiling is
bcrypt, not style: it hashes 72 bytes and silently drops the rest, so a 100-character
password would look accepted and behave like a 72-character one. Errors render under their
own box (`PasswordField` grew an `error` prop that deliberately renders *outside* the
`<label>` — anything labelable inside a label becomes part of its accessible name, the same
trap as the Show/Hide toggle), `noValidate` on the form so one voice speaks, and Supabase's
developer strings are translated (`friendlyAuthError`) with unknowns passed through rather
than hidden. The reset page uses the same rule, and `joinClub` now clamps the name instead
of letting a CHECK reject the insert — a rejected insert leaves an account with no member
row at all.

**The one rule that looks like an omission.** `signInSchema` checks only that a password
was typed. Every account made under the old six-character policy still exists; enforcing
the new minimum at sign-in would lock those members out of their own accounts. There is a
unit test named for exactly that, so a future tightening trips it.

**"Real" needed a decision, not a regex.** The live project answers `mailer_autoconfirm:
true` — sign-up hands out a session for `asdf@asdf.com`. Turning confirmation on is the only
honest check, and it is deliberately deferred to the session that deploys `send-letters` and
sets the Resend key (#8): the built-in mailer is rate-limited and does not reliably reach a
stranger, and unlike a pending reader, an unconfirmed account has **no Chief override**. An
empty promise ("check your email") is worse than an honest one, so the copy still says
"Account created — now sign in below."

**Proof.** `e2e/login-validation.spec.ts` (4 tests): a made-up address and weak password
produce both messages and **zero** requests to `/auth/v1/` (so the guard spec cannot itself
write a row — the suites stay read-only); the message is `aria-invalid`-linked and clears
on edit; an empty sign-in password asks for one without a request; and at 390px the longest
message adds no horizontal overflow. `npm test` 146 (16 new in `loginForm.test.ts`), e2e 25,
lint/tsc clean, `acceptance.sh` 8/8 green at 18:06 UTC.

**Left for the user, recorded in `AGENTS.md` §8:** `20261201000000_member_text_limits.sql`
needs a paste, and ends with its own proof; and `enable_confirmations` waits for the Resend
key. Stated plainly in decision 26: none of this stops a script from making thirty junk
accounts in five minutes — join-with-a-code or a captcha is the answer to that, and the
pending-reader gate is why it can wait.

**The live policy followed, same evening, and the first attempt taught the lesson.** A
single Management API `PATCH` (short-lived personal access token) set the project to 8 +
lowercase/uppercase/digits. The first call returned **`200`** and changed nothing: the API
names the fields `password_min_length` and `password_required_characters`, while
`config.toml` calls them `minimum_password_length` and `password_requirements`, and unknown
keys are ignored while the reply is the *old* config — a "Saved" of exactly the kind this
repo already distrusts. Corrected body, then two proofs that write nothing: an independent
`GET` reads back `8` and the three character classes, and a signup probe with a weak
password plus an unusable address answers `422 weak_password` naming both failures.
Existing passwords are not retested, so raising the minimum locked nobody out.

---

## Dec 1, 2026 — the submit form's real bug, and letters live except the sending

**The bug was a session, not a database.** A writer testing `/submit` got *"new row
violates row-level security policy"* with no table named. The three writes the form makes
— `submissions`, `authors`, and the upload into `manuscripts` — are granted **`to anon`
only**, so a browser holding a login token is `authenticated` and every one is refused;
Storage answers first, which is why the message named no table and why nothing was
half-written. Proven without writing a row: an insert that omits a `not null` column
answers `23502` when RLS **passed** and `42501` when it refused. The same probe showed
anon still passes, so the database was never the problem.

**The fix says so instead of widening the policies** (decision 25). `/submit` reads
`useAuth()`: while the session resolves it shows the genre heading and "Checking your
session…"; signed in it renders *"You can't submit while signed in"* with **Sign out and
submit**; signing out re-renders the form on the **same URL**, so `?genre=fiction`
survives. The button reads "Signing out…" while it works, because `signOut()` is a network
round trip and a dead-looking button is the bug this page exists to stop. Two e2e
assertions hold both halves: the visitor in `public-submission.spec.ts` (runs in CI) and
the member in `authenticated.spec.ts` (needs `.env.test`).

**Shipped and deployed:** `1f46e31` carries the gate *and* the letters work that was still
uncommitted — the two features share `authenticated.spec.ts`, so a two-commit split would
have left one commit red — and `e12a42f` changes the heading to state the rule rather than
the status. Pages green both times; the deployed bundle greps for the new string; the live
page at 390px has **0** horizontal overflow and the form returns with the genre intact.

**Letters: everything except the sending is live.** The migration is pasted — the API went
`PGRST205` → a real table, an anon INSERT answers `42501`, the test chief reads `[]`, and
the deployed Letters tab shows the queue. Then real data settled the rest: "exmple 1"
(Received) and **"Luna"** (submitted, then decided **Rejected**) prove the receipt trigger,
the decision path and the queue end to end — two letters now sit in `email_outbox`
(`received` and `rejected`, both `queued`) for Luna. **The trigger needs no further proof.**
Nothing has been sent: the function is not deployed and no Resend key is set.

**Two tests the new data forced us to fix.** The Letters e2e asserted an empty queue (or
"not set up yet"); one real receipt made it red, so it now asserts the panel's Send control
and ignores the count, which a submission legitimately changes. `scripts/acceptance.sh`
hardcoded 112/19 and read the *first* "N passed" line — a partial count on any run with a
failure — so it now reads the last match and fails on a failed count. Both were red for
the right reason before, and green after.

**Dec 1 acceptance, one command:** `npm test` 130 passed · `npm run test:e2e` 21 passed ·
`/`, `/app/`, `/tutorial/` all 200 · both auth probes land on the Pages app · keep-alive
green (after `gh workflow run keep-alive.yml` returned `HTTP 200 / Body: []`; the Nov 28
scheduled run was red and its log empty).

---

## Nov 19, 2026 — deadline verification pass, and #5's policy proof

**The full pass, read-only, on the deployed app:** `npm test` 112/112 ·
`npm run test:e2e` 19/19 · lint and `tsc -b` clean · site, `/app/` and `/tutorial/`
all 200 · both auth probes land on the Pages app · keep-alive green (Nov 16) · a
19-check Playwright walkthrough of the **deployed** URL (Chief: Staff tab, chips,
Reading panel, deep link; Reader: *Assigned to you*, the whole queue, no author
name, scoring controls, editor door) with no console errors beyond the fallback's
own 404. `VITE_DEMO_MODE=false npm run build` still greps **0** matches for the
demo credentials.

**#5's missing half was closed by the user, in SQL, and proved.** The
`pg_policies` read showed the old policy (no `active = false`), so the migration
was pasted and the one-boolean check then returned `true`:

```sql
select with_check ~ 'active\s*=\s*false' as db_is_the_gate
from pg_policies
where tablename = 'members' and policyname = 'members join once, first as chief';
```

Lesson worth keeping: the first read is what makes this provable. A dashboard
"Success" would not have told us *which* policy text was in place.

**Live-data truth, re-probed:** seven submissions (*Among Us* is the Nov 17 public
one, `Accepted`), eight members with **one pending** (the owner's own second signup),
three `chief_editor` rows (the demo, the owner's, and one that was not in the Nov 17
note), two ratings, one assignment on *The Last Ferry*.

**Phase 1 decisions, made that morning and proved from outside.** The Hanover student
reader was approved in the Staff tab (`member_audit`: `reactivate`, `false → true`,
08:50 UTC — the first outside read beat the click by a minute and correctly showed no
change, which is why the re-read matters). **"Among Us" stays `Accepted` on purpose**:
it is the end-to-end proof that the public form, the author row, and the decision
workflow work on real data, and no reset script may wipe it.

**The two documented probe objects were deleted** from the dashboard and the deletion
was proved with the chief's bucket listing; all six seed manuscripts survived. The same
listing turned up clutter the handoff did not know about — `curl-test/`,
`node-test-1790263302941/`, and seven UUID folders of test uploads no submission
references (only `a0093e54-…` is real: *Among Us*).

**Auth mail delivery was proved for the first time.** A password-reset request from the
live `/login`, using an existing chief account with a real inbox, **arrived** and the
link opened the change-password form. Routing had been proven before; delivery had not.
The caveat is now volume — the sender is still Supabase's shared, rate-limited demo
mailer.

---

## Nov 18, 2026 — reading assignments (issue #6, phase 1)

The other half of #6, and the thing "genre staffs" is not: a staff says who *can*
read fiction, an assignment says who is expected to read **this** manuscript.

- `assignments` table, `unique (submission_id, reader_id)`, **chief-writes only**
  (`20261118010000`). No `week_of` — no screen has a reading-week concept yet.
- A **Reading** panel on `/editor/:id`: pick one reader, or assign **a whole genre
  staff in one click** (a fan-out of individual rows, skipping anyone already on it).
  Each assignee renders as *Not read yet* / *Scored 4 / 5* / *Recused — needs
  reassignment*. The panel does not render for other editors, so reader names stay
  behind the `members` policy they already lived behind.
- The reader queue grew an **Assigned to you** box above the whole queue — a
  highlight, not a fence, so an unassigned piece is still read by someone.
- `demo-reset.sql` now restores the demo Reader's staffs, gives them one seeded piece,
  and deletes visitor-made assignments that point a demo account at a real manuscript.
- Deviations from the issue, recorded: no `week_of`; chief-only writes; the planned
  narrow `list_readers()` function dissolved rather than being solved (the chief can
  already read `members`).
- Verified Nov 18: `npm test` **112/112**, `npm run test:e2e` **19/19**, and a
  14-check browser pass over the deployed URL. Creating an assignment is a write, so
  the browser tests assert the panel renders but never press Assign.

## Nov 17, 2026 — five things in one session, then genre staffs

**1. Demo access became a build-time switch** (`VITE_DEMO_MODE`, #7 phase 1). A
production build now fails unless the flag is `"true"` or `"false"`; `false` drops the
credentials from the bundle rather than hiding the box, verified by grepping
`dist/assets/*.js` for **0**. `e2e/editor-gating.spec.ts` became flag-conditional so it
skips rather than fails against a no-demo build, and `playwright.config.ts` mirrors the
flag into `E2E_DEMO_ACCESS`. This is a gate, not a date: no published credential may
exist when the first real manuscript arrives.

**2. A new reader now waits for approval** (#5 phase 1,
`20261117000000_reader_approval.sql`). `active` defaults to `false`, the join policy
*refuses* a self-insert claiming `active = true`, the bootstrap chief branch stays
active, and `RequireAuth` renders a "waiting for approval" screen instead of an empty
queue that reads as a bug. Chief-only fork, because "any editor approves" would mean
widening `members` SELECT and handing every editor the whole staff list. **The
migration's `pg_policies` proof still has not been run** (see `gotchas.md` §1).

**3. `demo-reset.sql` was run for the first time and proven from outside**, after being
fixed so it no longer erases the demo's only rating.

**4. The live project was probed read-only and turned out not to be demo-only any
more** — a real submission through the public form, a real student reader, and
personal accounts. The docs had assumed a fictional dataset; see `gotchas.md` §3.

**5. Housekeeping:** `deploy-pages@v5`, a corrected Node note for §3, and a
teaching-vs-real callout in the tutorial.

**Then genre staffs** (`20261118000000_member_staffs.sql`, labeled Nov 18 in the file
name but built Nov 17): `members.staffs text[]` with a check constraint on the four
genre slugs, four toggle chips per person plus a "Who's on each staff" summary in the
Staff tab, a Staffs column in the staff CSV, and `staff_change` joining `role_change`
in the audit trail. Labels only — nothing filters a queue on it. Empty `{}` means
general staff, so every existing row behaved identically the moment it was applied.

**Verification pass over the deployed URL, Nov 17 (16/16):** both demo accounts land
where they should (reader → `/reader`, chief → `/editor`); the reader queue shows all
six seeded pieces and no author contact fields; the editor detail page shows author
name + email and the average; the CSV export downloads; `/app/submit` survives the
Pages fallback; refreshing a deep `/app/editor/<id>` link stays put; no console errors
(Pages' deep-link `404` excluded — that is the `404.html` fallback working). Plus, on
Nov 18, a 14-check pass covering the Staffs column, 16 genre chips, the reading panel
and the *Assigned to you* box.

## Nov 12, 2026 (evening) — the auth URLs finally point at the app

Both dashboard values became right, and all three probes redirect into the Pages app.
This cost three attempts across two days:

| Sent as `redirect_to` | Before | After |
|---|---|---|
| the deployed app | `localhost:3000` ❌ | the Pages app ✅ |
| `http://localhost:5173/` | itself ✅ | itself ✅ |
| nothing (the Site URL) | `localhost:3000` ❌ | the Pages app ✅ |
| a foreign site | `localhost:3000` ❌ | the Pages app ✅ |

Fix order, for the record: the **Redirect allow-list** got the Pages URL first (which
is why recovery mail started working while nothing else did), and the **Site URL** was
the second, later save. The Site URL is what confirmation / invite / magic-link mail
uses, because those are not built by `lib/appUrl.ts`. **Still unproven: delivery** —
routing says the link points at the app, it says nothing about whether Supabase's demo
mailer delivered it.

## Nov 12, 2026 — metadata stripping, export, demo access, the last pastes

- **Metadata stripping shipped** (`src/lib/scrub.ts`, #3 closed): images re-encoded
  through a canvas, `.docx` creator fields blanked, PDF info dictionary cleared, `.doc`
  warned about. It also closed a leak nobody had noticed — the stored object name used
  to be the author's own filename, and `manuscript_path` is visible to readers.
- **Export** landed in the app rather than as a script: the dashboard's **Export** tab
  writes submissions + authors + average score, reader scores and notes, and the staff
  list (Chief Editor only), all as CSV read through the signed-in session, so RLS
  governs it and no credential is stored anywhere. `npm run db:export` was never built
  and is not needed.
- **Demo access**: `/login` lists both demo accounts with one-click sign-in, and the
  README table was filled in.
- **Decision migration pasted**: the two check constraints
  (`submissions_status_check`, `submissions_decided_at_matches_status`) went in the same
  evening, so the six-status ladder is enforced by Postgres and not only by the UI.
- **A Reader who signs in no longer lands on `/editor`** — fixed by `landingFor()` in
  `lib/roles.ts`, plus a link to `/reader` on the editor wall.
- **Four junk submissions deleted** (Sep 24 probes) with
  `delete from public.submissions where created_at < '2026-10-01'`; verified from the
  API afterwards: 6 submissions, 6 author rows, and the queue opens on *The Last
  Ferry*. There is still no DELETE policy on `submissions`, so any future cleanup is
  another SQL paste, not an app action.
- **Show/Hide toggles** on all three password fields.

## Nov 11–12, 2026 — password recovery, and the auth-URL autopsy

Password recovery was built (`/forgot-password` → email → `/reset-password`, with an
expired-link state and a change-password mode) and then spent two days unable to
deliver. Each step looked like a different bug:

1. a link requested from the local dev copy came back to `localhost:5173` and read as a
   dead link — fixed by building links from the deployed URL (`lib/appUrl.ts`);
2. the failed click had *consumed* the single-use token, so the retry failed too — and a
   failed link then landed silently on the home page, fixed in `lib/authLink.ts`;
3. both were symptoms. The cause was the dashboard Site URL, found only by sending an
   invalid token to `/auth/v1/verify` and reading the redirect.

**And the way out of a lockout:** the user lost the password and the reset email could
not help, so the account was recovered with the SQL lever (`update auth.users set
encrypted_password = crypt(...)`). Password sign-in does not consult `site_url`; only
emailed links do. Recorded because it will happen to the club.

## Nov 10, 2026 — tests activated, editor workflow finished

- `app/.env.test` created with two throwaway accounts (`kennings.reader@…`,
  `kennings.chief@…`) **through the sign-up API** (confirmation is off, so no email
  round-trip). The test-Chief was then promoted to `chief_editor` through the Staff tab
  dropdown, which also exercised the role change and the audit trigger — it cannot be
  done through the API, because the update policy requires `is_chief_editor()` and the
  insert policy only allows `chief_editor` when `member_count() = 0`.
- **Decision workflow**: six statuses in five stages
  (`Received → In review → Shortlist → {Accepted | Hold | Rejected}`), `decided_at`, a
  confirm-gated decision panel, an undo, and two check constraints. The workflow
  dropdown is deliberately separate from the decision buttons.
- One real bug fell out of the first honest browser run: the sign-in helper raced the
  session write (a test bug, not an auth bug — see `gotchas.md` §6).
- Also found: a blank `TEST_SUPABASE_URL=` silently skipped the whole authenticated
  suite (see `gotchas.md` §6), and a Reader who signed in landed on `/editor` (fixed
  Nov 12).

## Oct 29, 2026 — live, and the reader flow became real

- Eight commits pushed; `app/.env.production` committed; the app deployed to GitHub
  Pages at `/app/` and verified in a real browser (`/app/` renders, `/app/submit`
  restores and lands on `/app/submit/genre`, `/app/editor/123` restores then gates to
  `/app/login`, and a real 404 still 404s).
- `app/supabase/seed.sql` applied: six sample submissions + authors, idempotent, with
  matching sample manuscripts under the `manuscripts/samples/` prefix.
- `20261029130000_ratings.sql` applied; `ReaderQueuePage` and `ReaderSubmissionPage`
  rewritten onto real data; `/reader` gated behind login; the fake data files deleted.
  The editor submission page gained the average of non-recused scores, the recusal
  count, and the written notes (reader names deliberately absent).
- Keep-alive cron added; it has fired on schedule (Nov 1, Nov 4, Nov 13, Nov 16).

## Oct 20–29, 2026 — the plan that the deadline ran on

- **Host chosen:** GitHub Pages under the existing Jekyll site, at `/app/`, over
  Netlify/Vercel — no new accounts, one deploy pipeline. Accepted consequences: Vite
  `base`, `BrowserRouter` `basename`, and a `404.html` fallback for deep links.
- **Demo accounts decided:** publish 1–2 throwaway accounts in a "Demo access" box and
  in the README. Publishing credentials for a project with fake data is not a
  vulnerability; the anon key is public by design. The `service_role` key still must
  never be committed.
- **The init migration was pasted, not pushed** (Oct 29): the project was found paused
  on Oct 27, restored, and `20261013000000_init.sql` pasted into the SQL editor. Live
  now has `member_audit`, `is_active_member()`, `is_chief_editor()`, the audit trigger,
  and the corrected policies. The security story is real.
- **`config.toml` is not the source of truth for auth URLs** — the dashboard is, and
  only a probe tells you what the project believes.

---

## Issues that closed, and the narrative that went with them

**#1 — Wire the Member Manager to `members`.** Done and live: roles,
deactivate/reactivate, RLS gating, and the audit trail all work against real rows.
Remaining: invite links / "join with a code" instead of open self-signup.

**#2 — Automated testing.** Closed Nov 10. Vitest green including live anon-RLS, and
Playwright green including the authenticated browser tests. The pgTAP run
(`app/supabase/tests/rls.test.sql`) still needs Docker, which is not installed.

**#3 — Strip metadata from uploads.** Closed Nov 12 in the browser (`lib/scrub.ts`) —
see `decisions.md` #16 for why the Edge Function lost, and `gotchas.md` §4 for the
residual risk.

**#4 — Activate the authenticated RLS tests.** Closed Nov 10. The suite proves the
security story both ways: through the API (`is_editor()` false, `SELECT authors`
returns `[]`, exactly one visible `members` row) and through the browser (a reader sees
the queue but no author identity). A fresh clone (no `.env.test`) still gets 7 clean
skips, and CI has no credentials by design.

**The auth-URL blocker.** Resolved Nov 12 — see above. It was the one thing that
looked like a code bug and was a dashboard value.

---

## Useful CLI commands confirmed present in Supabase CLI v2.120.0

`supabase db query --linked` (runs SQL against the linked project — good for auditing
`pg_policies` without a DB password), `supabase config push`, `supabase db push
--include-seed`, `supabase storage rm`, `supabase functions deploy`.

## Credentials that were needed to start (kept for the next setup)

1. **Supabase personal access token** — Dashboard → Account → Personal Access Tokens,
   for `npm run db:login`.
2. **Project database password** — Project Settings → Database, for `npm run db:link`.
3. Git name/email — set Oct 29, `Alexis Brockway
   <155980055+Alexis-Brockway@users.noreply.github.com>`, repo-local. The noreply
   address keeps a personal email out of a public repo's history.
