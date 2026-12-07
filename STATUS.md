# Project status — Dec 7, 2026

Everything in one place: what is live, what was verified and when, what shipped
today, and what is left. `AGENTS.md` is the short handoff for agents (state,
commands, schema, the gotchas that bite first); its long tail — every gotcha, the
history, the decisions with reasoning — lives in `agent-docs/`. This page is the
summary a human reads first.

---

## What this is

A submission manager for **Kennings**, Hanover College's literary journal — built
to replace a paid platform (Submittable). Writers submit, readers score blind,
editors decide. Blind review is enforced by database rules (row-level security),
not by the interface: readers have no policy on the `authors` table at all, so a
reader cannot learn who wrote a piece even by calling the database directly.

---

## Where it lives

| Thing | Address |
|---|---|
| The app | `https://hanover-cs461.github.io/senior-project-2026-2027-Alexis-Brockway/app/` |
| The site (proposal, tutorial, slides, handoff page) | `https://hanover-cs461.github.io/senior-project-2026-2027-Alexis-Brockway/` |
| For the club | the site's `/handoff.html` |
| Code | `Hanover-CS461/senior-project-2026-2027-Alexis-Brockway` on GitHub |
| Data, auth, file storage | Supabase project `qsynlsbltpnhzncpqerz` (free tier) |

The URL is owned by the class organization and **will not outlive the course**.
The fix is a DNS record on `kenningsliteraryjournal.com`, deliberately scheduled
after the deadline (see "What is left").

---

## Dec 7 — the letter function exists now; the key is what is left

**What you saw:** pressing **Send** answered *"Failed to send a request to the Edge
Function"* — a sentence that reads like the internet being down. It was not. The
`send-letters` function had never been deployed, so there was nothing at the address the
button called.

**Why it disguised itself.** Before the browser is allowed to call a function it asks
permission first (a cross-origin preflight request). With no function deployed, that
permission request is answered `404`, and the answer does not list `content-type` among the
headers it allows — so the browser cancels the call before it is ever sent, and the mail
client library reports its generic "failed to send a request" line, with no HTTP status for
the app to read and explain. Same dead number, different dial tone.

**Fixed, and proved from outside (no dashboard, no "Success" to trust):**

| Probe | Before | Now |
|---|---|---|
| `POST` with no token | `404 NOT_FOUND` | `401` *Missing authorization header* |
| `POST` with the public anon key | `404 NOT_FOUND` | `403` *"Only an active editor may send letters."* — Postgres's `is_editor()` gate |
| `POST {"dryRun": true}` as the test Chief | — | **5 letters** rendered, `sent: 0`, `failed: 0` |
| Preflight `OPTIONS` | `404`, `content-type` not allowed | `200`, `content-type` allowed |
| `POST` with no key set, no `dryRun` | — | `503` *"Mail is not configured yet…"* |

The five letters waiting are three receipts ("Luna", "extra credit", "extracredit"), one
rejection ("Luna") and one acceptance ("extracredit"). All five render with the writer's
name, subject and plain-text body, so the wording can be read before anything is mailed.

**Also changed:** `describeInvokeError()` in `lib/emailOutbox.ts` no longer repeats the
bootless "failed to send a request" line. With no response to read, it now says the
likeliest cause is that the function has not been deployed and points at its README.
`lib/emailOutbox.test.ts` (4 tests) pins the four shapes: browser-side failure, `404`, the
function's own `403`, and a successful answer. Suite: **150 passed**.

**Deploy recipe that worked** (one line, no `db:link`, no Docker, no dashboard):
`npx supabase functions deploy send-letters --project-ref qsynlsbltpnhzncpqerz --use-api`
with a `sbp_…` personal access token in `SUPABASE_ACCESS_TOKEN`. **The key pair was then
set** (`RESEND_API_KEY` + `FROM_EMAIL=onboarding@resend.dev`) and read back; one letter was
delivered to the account holder's inbox to prove the sender, and the queue itself stayed at
five `queued` rows with `attempts = 0`.

### The demo logins are off the sign-in page (Dec 7)

Asked for plainly: *"delete it from the sign in page."* No database change was needed —
the switch already existed for this (decision 18). `app/.env.production` went from
`VITE_DEMO_MODE=true` to `false`, and the box, its component and both addresses are gone
from the built bundle rather than hidden behind a flag at runtime.

Proved on the production build, not the dev server: `grep -c` for
`kennings.chief@example.com`, `kennings.reader@example.com` and even the words
`Demo access` → **0** in every emitted chunk. The build was then served at its real
`/app/` path and loaded at 390px: the sign-in form, tabs, Show toggle and
"Forgot your password?" all render, **no** demo box, **0** horizontal overflow, no failed
requests.

**What this is not:** the accounts still exist. Their passwords remain in git history, so
this removes the advertisement, not the credential — deleting the users is still issue #7
phase 2, and the local suites keep signing in as them (the dev server still shows the box,
and `E2E_DEMO_ACCESS` follows the dev server). A visitor to the live site now has to create
an account and wait for a Chief to activate it, which is the intended behaviour for real
manuscripts.

### What is left on letters, exactly

The secrets are set, so the app can send. What is still true:

- `onboarding@resend.dev` delivers **only to the address that owns the Resend account**
  (`brockwaya27@hanover.edu`) until the club's DNS carries SPF/DKIM. That is why the five
  queued letters stay queued: four are addressed to other people, and a send would get a
  `403` from Resend for each, burning an `attempts` count on a real letter.
- The whole chain (form → receipt trigger → queue → function → Resend → inbox) is proved on
  a throwaway submission made with the owner's own address, then **Send now** on that one
  submission — that button is scoped by `submissionId`, so the four real letters are safe.
- The key was pasted into a chat transcript while testing, so rotating it once the flow is
  confirmed is cheap insurance: revoke it in Resend, make a new one, re-run the command
  above.

Letters to writers stay blocked on the club, not the code.

---

## Verified on Dec 1 (`./scripts/acceptance.sh`, 8/8 green)

Read-only, one command, and the numbers below are the ones it printed (the day's work re-ran
it at 18:39 UTC, which is where the 146/26 come from):

| Check | Result |
|---|---|
| `npm test` (unit + live anon-RLS) | **146 passed** |
| `npm run test:e2e` (Chromium) | **26 passed** |
| `npm run lint` / `npx tsc -b` | exit 0 (the same warnings only) / clean |
| Live site, `/app/`, `/tutorial/` | **200 / 200 / 200** |
| Both auth probes | land on the Pages app |
| Keep-alive last run | **success**, Dec 1 17:38 UTC — after a manual dispatch |

### Sign-in hardening, later on Dec 1 (decision 26)

Two fair questions: *is that a real email*, and *can someone hack the site by typing
anything into those boxes*. The second was already answered by the architecture — values
travel as data to PostgREST (never concatenated into SQL), React prints text as text (zero
`dangerouslySetInnerHTML` in the tree, letters are plain text), and RLS is the boundary. So
a `<script>` in the name box is a silly name, not an attack.

What *was* missing was ordinary validation, and now it is there: `lib/loginForm.ts` holds
the rules the page and the reset form share — a trimmed address that must look like one,
name 1–100, password 8–72 (bcrypt drops everything past 72 bytes, so a longer one would
*look* accepted and behave like its first 72). Messages render under their own box, marked
`aria-invalid` and tied by id. Sign-in checks **only** that a password was typed, on
purpose: accounts made under the old six-character rule must still open themselves.

The first question has no form-shaped answer. Only a confirmation link proves an address
is real, and it is still off — the built-in mailer is rate-limited and does not reliably
reach a stranger, while a Chief **cannot** approve an unconfirmed account. So the switch is
scheduled for the session that deploys `send-letters` and sets the Resend key, not before.
Until then a made-up address buys an inactive reader who can read nothing (decision 19).

**Proved, not argued:** `e2e/login-validation.spec.ts` types a made-up address and a weak
password, asserts both messages, and asserts **zero** requests reached `/auth/v1/` — the
spec that guards the rule also proves it writes nothing. At 390px the longest message
adds no horizontal overflow.

**Two steps still need your hands** (they are list items 1–2 in `AGENTS.md` §8):
`20261201000000_member_text_limits.sql` needs a paste (it ends with its own proof), and
email confirmation waits for the Resend key. **The live password policy is done** — see
below.

### A chief cannot change their own role, and it is not about the dropdown

The Staff tab already rendered the role dropdown and the Deactivate button with
`disabled={isSelf}` — so the screen said no and the database said nothing. The policy
behind it asks *"are you a chief editor?"*, never *which* member is being edited, so a
single `PATCH /rest/v1/members?id=eq.<own row>` with `{"role":"reader"}` walked around it.

The consequence is worse than a mis-click: with **zero active chief editors** nobody can
approve a reader, assign work, or send a letter, and the bootstrap rule only promotes
someone while `members` is **empty** — so once the table has rows, the club is bricked and
only SQL gets it back. That is the argument for putting the rule in Postgres.

`20261201010000_member_self_change_guard.sql` adds a `before update` trigger that refuses a
changed `role` or `active` when `new.user_id = auth.uid()`, with a sentence the page can
show instead of `new row violates row-level security policy`. It is a trigger rather than
`with check (user_id <> auth.uid())` for two reasons: the blunt policy would also forbid a
chief editing their **own genre-staff chips** (a label, not a permission), and a trigger
can say why. `auth.uid()` is null in the SQL editor, so emergency repair is unaffected —
the recipe is now in `gotchas.md` §2.

The UI changed with it: the *(you)* row shows the role as text with "Your own role isn't
yours to change" rather than a greyed control that reads as a broken page, and the
Deactivate button is replaced by "Can't deactivate yourself". Asserted read-only in
`authenticated.spec.ts` (the *(you)* row has no `<select>` and no Deactivate button; every
other row still does).

**Worth recording:** the new spec failed its first run because the dev server on :5173 was
serving a stale module — the exact `/mnt/c` watcher trap in `AGENTS.md` §3. Killing by port
and letting Playwright boot its own server fixed it. 146 unit, 26 e2e.

**Still needs the paste** (`AGENTS.md` §8 item 2): until the migration lands, the screen
says no and a `PATCH` still says yes.

**Pasted and proved, same night.** Both migrations are live and were checked from outside
with the deployment's own test chief, not by the editor's "Success":

- self-demotion → `403`, *"You cannot change your own role or deactivate yourself…"*;
- a 101-character name → `400 / 23514` naming `members_name_length`;
- a 262-character email → the same for `members_email_length`;
- the member row reads back unchanged after every attempt.

The first text-limits paste **had not landed at all**: the 101-character probe came back
`204` and actually renamed the test chief (restored immediately, and the audit trail only
records role/active changes, so nothing was polluted). That is `gotchas.md` §1's "a failed
paste rolls back and looks like nothing happened", met for the second time in this repo —
and the reason the rule now reads: **prove a schema paste by making it refuse something**.

### The live password policy, set the same evening

`config.toml` said 8 + letters-and-digits; the project still said 6, because a config file
is not a deploy. One Management API `PATCH` closed the gap — and the first attempt was a
silent no-op: the API's fields are `password_min_length` and `password_required_characters`,
not the `minimum_password_length` / `password_requirements` names in `config.toml`, and it
answers **`200`** to a body of unknown keys while returning the *old* config. The reply is
the config, not a receipt.

Proved twice, neither of which writes a row: an independent `GET` reads back
`password_min_length = 8` and the three character classes, and a signup probe with a weak
password and an unusable address answers
`422 weak_password: "Password should be at least 8 characters. Password should contain at
least one character of each: …"`. Existing passwords are not retested, so nobody was locked
out. Recipe and the trap: `gotchas.md` §2.


Browser checks on the **deployed** app that day: `/app/submit?genre=fiction` at 390px shows
*"You can't submit while signed in"* with **0** horizontal overflow and returns the form on
the same URL after signing out; the Letters tab opens the live queue as Chief
(*"Nothing waiting to go out"* at the time, two letters since). `acceptance.sh` itself was
fixed the same day: it had hardcoded 112/19 and read the first "N passed" line, which is a
partial count on any run with a failure.

---

## Verified on Nov 19 (deadline pass — suites, live probes, browser walkthrough)

Run from this machine, read-only; nothing about the app changed to get these.

| Check | Result |
|---|---|
| `npm test` (unit + live anon-RLS) | **112/112**, 12 files, 0 skips |
| `npm run test:e2e` (Chromium) | **19/19**, 0 skips |
| `npm run lint` / `npx tsc -b` | exit 0 (the same warnings only) / clean |
| Live site, `/app/`, `/tutorial/` | **200 / 200 / 200** |
| Auth probe with `redirect_to` | `location:` → the Pages app, `#error=otp_expired` ✅ |
| Auth probe without `redirect_to` | `location:` → the Pages app, same `otp_expired` ✅ |
| Keep-alive cron (last run) | **success**, Nov 16 14:31 UTC — next due today |
| Browser pass over the **deployed** app | **19/19**, no errors beyond the expected fallback 404 |
| Reader-approval policy (`pg_policies`, pasted Nov 19) | `db_is_the_gate` → **`true`** — the database, not just the app, refuses a self-approving sign-up |
| Password-reset email delivery (Nov 19) | **arrived in a real inbox, link opened the change-password form** ✅ |
| Storage probe objects (Nov 19) | `probe.txt` and `samples/probe-test.txt` **deleted**, proved with the chief's bucket listing; six seed manuscripts intact |
| Phone-sized layout (Nov 19) | the header clipped 30px past the right edge at 390px; media queries added, e2e still **19/19**, live screenshot now has **0** overflow |

What the deployed walkthrough proved (signed in through the published demo buttons):

- Chief lands on `/editor`; the **Staff** tab shows the Staffs column, 32 genre
  chip buttons (16 people × 2 states), and "Who's on each staff".
- Six of the seven queue rows open; the **Reading** panel renders on all of them,
  *The Last Ferry* still carries its one assignment with a live state and a
  populated reader picker.
- A deep `/app/editor/<id>` URL survives the Pages fallback unchanged.
- Reader lands on `/reader` and sees **Assigned to you** above *The whole queue*;
  **no seed author name appears** on the queue or on a submission page; the
  manuscript/notes/score controls render; `/editor` shows the denial with the
  "Go to your reader queue" link (the door is a message, not a redirect).
- The only console noise is the Pages fallback's own 404 — the hack working.
- **At phone size (390px)** the same reader view loads cold with **zero horizontal
  overflow** after the Nov 19 media-query fix, and the screenshot at
  `docs/assets/reader-queue.png` carries **no author name** — it is linked from the
  club-facing handoff page as the visible proof of the blind-review claim.

---

## Verified on Nov 18 (nothing assumed)

| Check | Result |
|---|---|
| `npm test` (unit + live anon-RLS) | **112/112**, 13 files, 0 skips |
| `npm run test:e2e` (Chromium) | **19/19**, 0 skips |
| `npm run lint` | exit 0 (warnings only, unchanged) |
| `tsc -b` | clean |
| Live site and `/app/` | **200 / 200** |
| Keep-alive cron | green Nov 13 and Nov 16 |
| Pages deploy runs | every run since Nov 11 green |
| Browser walkthrough of the **deployed** app | **14/14**, no console errors |

What the walkthrough proved, signed in through the published demo buttons:

- Chief lands on `/editor`; the **Staff** tab shows a Staffs column, 16 genre chips
  (four per member), and "Who's on each staff" naming Test Reader on Fiction and Poetry.
- *The Last Ferry* carries a **Reading** panel with one assignee marked *Not read yet*
  and a populated reader picker.
- Reader demo lands on `/reader` and sees **Assigned to you** at the top with that piece
  **and** the whole queue below it — and no author name anywhere on the page.
- `/app/submit` survives the Pages fallback; deep `/app/editor/<id>` links stay put.
  The only console noise is that fallback's own `404`, which is the hack working.

Also probed: anonymous listing of the `manuscripts` bucket returns `[]`, so the
file boundary holds.

---

## What the live project actually holds (re-probed Dec 1, read-only)

Signing in as the published demo Chief and reading the rows turns up more than
the seed file describes:

- **Nine submissions, not six.** The six seeds, then **"Among Us" (Poetry, Nov 17,
  `Accepted`)**, **"exmple 1" (Nov 19, `Received`)** and **"Luna" (Nov 19, `Rejected`)** —
  all three arrived through the public form, and Luna then went through the decision
  workflow. **Keep all three exactly as they are:** they are the end-to-end proof that the
  public form, the author row and the decision workflow work on data nobody typed by hand.
  `demo-reset.sql` touches seed UUIDs only, so it leaves them alone (decision 23).
- **Two letters are queued** in `email_outbox`, both for Luna (`received` and `rejected`,
  both `queued`). That is the receipt trigger and the decision path proved on real data.
  *(Dec 7: five now — see the Dec 7 section. Still nothing sent: the function is deployed
  but no Resend key is set.)*
- **Seed statuses are back where the seed says.** The Nov 17 drift was reverted by
  `demo-reset.sql`: *The Last Ferry* is `In review`, *Porcelain* is `Shortlist`.
- **Eight member rows, one pending.** The pending one is the owner's own second signup
  (a `gmail.com` address under their own name) — #7's cleanup, not a stranger. The
  `hanover.edu` student address that was waiting was **approved Nov 19**, and proved from
  outside: `member_audit` shows `reactivate`, `false → true`, 08:50 UTC.
- **Three rows hold `chief_editor`**: the published demo account, the owner's own
  second account (confirmed Nov 17), and one more personal address that was **not**
  in the Nov 17 note. Anyone with that role can read `authors`, so confirm whose it
  is before a real reading period — that is #7's territory, not a new issue.
- **Two ratings**, and **one assignment** — *The Last Ferry*, still the seeded one.

RLS still holds — a reader sees no author identity — so this is not a blind-review
breach. It is the demo looking untidy, plus the risks #5 and #7 describe happening
in miniature. `app/supabase/demo-reset.sql` is the undo for the six seeded pieces;
it deliberately leaves the three non-seed rows alone.

---


## Fixed Nov 19, deployed Dec 1 — the submit form explains a signed-in tester

A writer testing from a browser still signed in as staff got *"new row violates
row-level security policy"*: the form's three writes are granted to `anon` only,
so the storage upload was refused before anything else ran. **Nothing was
half-written** — no row, no object, nothing to clean up — and no policy changed.
`/submit` now reads the session and says *"You can't submit while signed in"*,
naming the account, over a **Sign out and submit** button, which puts the form
back on the *same* URL (the genre survives, and the button reads "Signing out…"
while it works). Two e2e assertions cover both halves: the visitor in
`public-submission.spec.ts` (runs in CI) and the member in
`authenticated.spec.ts`.

Shipped as `1f46e31` (with the letters work, which was still uncommitted — the two
features share `authenticated.spec.ts`) and `e12a42f` (the heading states the rule), both
pushed and both Pages runs green. The **live** page was then checked at 390px: the gate
shows, **0** horizontal overflow, and signing out returns the form with
`?genre=fiction` intact.

Two tests the new live data forced: the Letters e2e asserted an *empty* queue (one real
receipt made it red — it now asserts the Send control and ignores the count), and
`scripts/acceptance.sh` hardcoded 112/19 and read the first "N passed" line (it now reads
the last match and fails on any failed count).

---

## Shipped today (committed and deployed)

Dec 1 — letters live except the sending, and the public form states its rule:

- **`1f46e31` — the submit gate, plus the letters work.** `/submit` refuses to render a
  form a signed-in visitor cannot use (decision 25) and offers one button that signs out
  and returns the same URL. The same commit carries the outbox feature that was sitting
  uncommitted: `20261120000000_email_outbox.sql`, `send-letters`, the Letters panel and the
  Letters tab. Two commits were impossible without one of them being red — they share
  `authenticated.spec.ts`.
- **`e12a42f` — the heading states the rule:** *"You can't submit while signed in"*, then
  the sentence about editor or reader. Both runs green, both deployed.
- **The outbox migration was pasted** and proved from outside: `PGRST205` → a real table,
  anon INSERT answers `42501`, the chief reads `[]`, and the deployed Letters tab opens the
  queue.
- **Real data settled the rest:** "exmple 1" and "Luna" arrived through the public form,
  and Luna was decided `Rejected` — which queued the `received` and `rejected` letters.
  Nothing has been sent: the function is deployed (Dec 7) but no Resend key is set.

Nov 18 — the two halves of the editor's people-work:

- **`6c52195` — genre staffs.** `members.staffs` is a `text[]` of the four genre slugs
  with a check constraint; the Staff tab gained four toggle chips per person plus a
  "Who's on each staff" summary, and the staff CSV export gained a Staffs column.
  **Labels only** — a team says who usually reads what and never changes what a reader
  can open. Empty `{}` means general staff, so no row had to be backfilled.
- **`1d1944f` — reading assignments.** A new `assignments` table (one row per
  submission + reader, unique together), written **only by the Chief Editor**. The
  submission page has a **Reading** panel: pick one reader, or assign a whole genre
  staff in one click (a fan-out of rows, skipping anyone already on it). Each assignee
  reads *Not read yet* / *Scored 4 / 5* / *Recused — needs reassignment*. The reader's
  queue shows **Assigned to you** above the whole blind queue — a highlight, not a
  fence, so an unassigned piece is still read by someone.
- **`1f05bf4` — no "Unknown reader" flash.** Assignments and the reader list are two
  queries; the panel now waits for the names instead of printing a placeholder row.
- **`3cfa81c`** — recorded the 14-check pass over the deployed app in `AGENTS.md`,
  plus the staffs/assignments gotchas and glossary entries.
- **`demo-reset.sql`** now also restores the demo Reader's staffs, seeds one
  assignment, and deletes assignments a visitor made from a demo account to a real
  manuscript. Applied and proved from the API.

Nov 17 — the deadline-week risks:

- **#5 phase 1 — a new reader waits for approval.** `members.active` now defaults to
  `false`, the join policy refuses a self-insert that claims `active = true`, and the
  app shows a "waiting for approval" screen instead of an empty queue. Chief-only, by
  design. The app half is deployed and running; whether the migration paste landed is
  the one thing not provable from here (see the check in "What is left").
- **Demo reset — run and proven.** `demo-reset.sql` was pasted and its effects verified
  from the outside: *The Last Ferry* back to `In review`, *Porcelain* to `Shortlist`,
  the `hello notes` rating gone, the seeded `2` present, and the Nov 17 submission
  untouched.
- **`74c4fa0`** — `demo-reset.sql` now re-seeds one rating instead of leaving the
  demo with none, plus `deploy-pages@v5` (green), the Node-22 documentation fix, a
  teaching-vs-real callout in tutorial part 4, and the live-state probe written down
  in `AGENTS.md` §7. One "Node.js 20 is deprecated" warning line remains, from four
  actions' own runtimes; left deliberately (§3).
- **`5107b20`** — made demo access a **build-time** decision (`VITE_DEMO_MODE`), so
  the published logins cannot reach a live build by accident. Details below.

- **`5361e34`** — recorded the Nov 17 verification pass in `AGENTS.md` and the
  README, and named the two stray probe objects as a known wart.
- **`a872df2`** — gave the site a **front door**: `docs/index.md` now leads with
  *"Open the live app →"*, a **QR code** (`docs/assets/app-qr.png`, decoded and
  confirmed to point at the app URL), and a link to the new handoff page.
  Before this, the site did not link the app at all — only someone who already
  knew the `/app/` subpath could find it.
- **`ebd4b9c`** — constrained the QR to 220px so it doesn't swallow the page.
- **`3740d4b`**, **`d16124d`** — filed and described the four open issues in
  `AGENTS.md` §8.
- **`docs/handoff.md`** — one page for the club: what they inherit, the
  free-tier pause ritual, the demo-reset lever, and what is not built.
- **`app/supabase/demo-reset.sql`** — paste-to-undo for a public demo: restores the six
  seed statuses (with `decided_at` travelling alongside), clears sample ratings, puts
  both demo logins back in their roles, and since Nov 18 restores staffs and one
  assignment. **Executed and proved** — see the Nov 17 entry above.
- **Issue #5** — require an editor to approve a reader before the queue opens.
  *Done and proved Nov 19: the policy is applied, and the `pg_policies` check returns
  `true`, so the database itself refuses a self-approving sign-up.*
- **Issue #6** — let editors assign submissions to readers. *Phase 1 built Nov 18; the
  reading-week half is still open.*
- **Issue #7** — take the published demo logins out before a real reading period.
  *Phase 1 built (the build-time switch); deleting the accounts is the gate.*
- **Issue #8** — send real email (auth mail off the demo mailer, then decision letters).
  *Delivery is proved (Nov 19: a reset mail arrived and its link worked); volume and
  spam placement still belong on Resend.*

---

## The demo-mode switch (issue #7, phase 1) — done and green

`VITE_DEMO_MODE` is now a **build-time** decision (`5107b20`), so the published logins
cannot reach a live build by accident. Seven files:

| File | Change |
|---|---|
| `app/src/lib/demoMode.ts` | **new** — `DEMO_ACCESS_ENABLED`, the build-time rule and its reasoning |
| `app/src/components/DemoAccessBox.tsx` | **new** — the only module that holds the demo credentials |
| `app/src/pages/LoginPage.tsx` | renders the box behind the flag; no longer imports credentials |
| `app/vite.config.ts` | a production build **fails** unless `VITE_DEMO_MODE` is `"true"` or `"false"` |
| `app/.env.production` | `VITE_DEMO_MODE=true` for the graded demo build |
| `app/playwright.config.ts` | mirrors the dev server's view into `E2E_DEMO_ACCESS` |
| `app/e2e/editor-gating.spec.ts` | the demo-box spec skips when demo access is off |

Verified Nov 17 after the refactor, not assumed:

- `npm run test:e2e` **17/17**, including the demo-box spec, so the
  `E2E_DEMO_ACCESS` wiring is right.
- `npm test` **71/71**, `npm run lint` exit 0, `tsc` clean.
- `VITE_DEMO_MODE=false npm run build` → **zero** matches for either demo address
  in `dist/assets/*.js`.
- `VITE_DEMO_MODE= npm run build` → fails loudly with the intended message.
- The default build (`.env.production` → `true`) still contains both addresses, so
  the graded demo is intact — confirmed against the **live** bundle after the Pages
  deploy of `a608762` went green.

Phase 2 of #7 is still the gate: before a real reading period the two accounts
must be **deleted** (not just switched off), because the passwords are in git
history.

---

## What is left

### Dec 1 — the deadline is behind us, and the evidence is green

`./scripts/acceptance.sh`, run Dec 1, **8/8**:

```
PASS  npm test — 130 passed
PASS  npm run test:e2e — 21 passed
PASS  GET /  ·  GET /app/  ·  GET /tutorial/   (all 200)
PASS  auth probe (redirect_to=…) — the Pages app
PASS  auth probe (no redirect_to) — the Pages app
PASS  keep-alive last run — success 2026-12-01T17:38:09Z
8 passed, 0 failed
VERDICT: green — safe to present.
```

The **Nov 28** scheduled keep-alive run was red with an empty log; a manual
`gh workflow run keep-alive.yml` answered `HTTP 200 / Body: []` within seconds, so the
project was awake and the red was a pause or a missed run. Dispatch it before believing
a pause.

### Anything still waiting on you?

One SQL item from today is closed — both migrations are **pasted and proved from outside**:
the 101-character name and 262-character email probes now answer `23514` naming
`members_name_length` / `members_email_length`, and a self-demotion answers `403`. The
first text-limits paste had silently not landed, and only the probe caught it — see
`AGENTS.md` §8.

The letters' sending half is **done as far as the code can go** (Dec 7): function deployed,
both secrets set and read back, one letter delivered to the owner's inbox, and the four
real letters deliberately left `queued` because Resend's test sender will only write to the
account holder. What is left is the club's DNS — verifying `kenningsliteraryjournal.com` in
Resend — plus two small chores: rotate the Resend key that was pasted into a chat while
testing, and (optional) prove the **Send now** button on one throwaway submission.
Details in `AGENTS.md` §8 #8.

### Open issues, in the order I would defend

| Order | Issue | Why here |
|---|---|---|
| 1 | **#8 phase 1** — host the letters on a real domain | Function deployed and gated, secrets set, one letter delivered (Dec 7). What remains is Resend verifying `kenningsliteraryjournal.com`, which is the club's DNS |
| 2 | **#7 phase 2** — delete the demo accounts | The login page no longer publishes them (Dec 7), but the passwords are still in git history and the Chief can still read `authors`, so the accounts themselves are still the gate |
| 3 | **#8 phase 0** — Resend as Supabase Auth's SMTP | Blocked on the club's DNS; turns "a reset mail arrived once" into "mail survives a reading period" |
| 4 | **#6 remainder** — reading weeks and workload counts | Phase 1 (assignments) is built and live; weeks are a scheduling feature, not a security one; the decided model is recorded in `AGENTS.md` §9 #22 |

(#5 is **closed** — the migration is applied and the `pg_policies` check returns `true`.)

### Decisions waiting on you

- **#5:** **answered Nov 19** — approval stays the **Chief Editor's alone** (no schema
  change, no widening of `members` SELECT). The live policy is applied and proved; a
  student was approved and the audit row names the chief who did it.
- **#6:** **answered Nov 18** — assignments are **advisory**: the queue shows
  *Assigned to you* above everything else, because strict RLS assignment would hide an
  unassigned story from everyone. Only the Chief Editor hands work out; that is the
  recorded trade-off (a chief who is offline is a bottleneck).
- **#8:** does `Hold` get a letter, and whose words are in it? That is Kennings'
  voice, not the project's.

### Blocked on someone else

- **DNS on `kenningsliteraryjournal.com`** — the custom domain, Resend's SPF/DKIM,
  and therefore working mail all sit behind the club's DNS access.
- **Deleting the orphan storage uploads** — needs the dashboard or a service key; the
  two documented probes are already gone.

---

## The four things to remember

1. **No published credential after go-live.** The demo Chief Editor can read
   `authors`, and its password is in git history even though the sign-in page stopped
   printing it on Dec 7. That is why deleting the accounts (#7 phase 2) is still a gate,
   not a tidy-up.
2. **The security story is the database, not the UI.** Anything that moves author
   identity into `submissions`, or gives readers a policy on `authors`, breaks the
   whole point of the project.
3. **The free tier pauses after ~7 days idle.** The keep-alive cron pings it every
   3 days; a **red run means paused**, not broken — but dispatch
   `gh workflow run keep-alive.yml` and read its HTTP line before believing it, because
   a scheduled run can fail for its own reasons (Nov 28 was red, and the project was up).
   GitHub disables scheduled jobs after 60 days without a commit — any commit restarts it.
4. **A dashboard "Saved" is not saved** until proven from outside. The Site URL
   appeared to save twice while the project kept the old value.

---

## Where the detail lives

- `AGENTS.md` — the short handoff for agents: state, commands, schema, RLS, the gotchas
  that bite first, open work, decisions
- `agent-docs/` — the long tail: `gotchas.md` (every gotcha in full), `history.md` (what
  was built when, and what was proven), `decisions.md` (the 22 decisions with reasoning)
- `app/README.md` — developer docs: commands, RLS matrix, known gaps
- `docs/handoff.md` — the club-facing page (also live on the site)
- `app/supabase/demo-reset.sql` — the undo for a vandalised demo
