# AGENTS.md

*Read this first.* This is the onboarding/handoff file for any AI agent (or human)
working in this repo. Last updated **Dec 1, 2026**.

**This file holds current truth.** The long tail lives in `agent-docs/` so that the
file an agent reads on every turn stays small:

| File | What is in it |
|---|---|
| `AGENTS.md` | this file — what the project is, current state, commands, schema, the gotchas that bite first, open work, decisions |
| `STATUS.md` | the dated one-pager for a human: what is live, what was verified today, what is left, what needs your hands |
| `agent-docs/gotchas.md` | **every** gotcha in full, grouped by where it bites |
| `agent-docs/history.md` | what was built when, and what was proven — newest first |
| `agent-docs/decisions.md` | the 22 decisions with their reasoning (numbers are stable and cited from code) |
| `app/README.md` | app-level docs: live URLs, RLS matrix, commands, known gaps |
| `docs/handoff.md` | the club-facing page (published on the site) |

**Two rules keep this file useful.** (1) Session narratives and resolved issues go to
`STATUS.md` or `agent-docs/history.md` — this file gets at most a one-line pointer.
(2) A new gotcha gets one line here only if it will bite in the first hour; otherwise
it goes straight into `agent-docs/gotchas.md`.

**§10 is the operating contract** — how the person you are working with wants to be
talked to. Read it before your first message.

---

## 1. What this project is

CS senior project (2026–2027): replace the college literary magazine's paid
submission platform (Submittable) with a custom, **club-scoped** web app that runs the
whole editorial workflow — submission intake, blind review, reader notes, and decision
letters — at nearly zero cost. Built for **one club**, not a platform, which is what
makes it finishable in one semester. The central CS idea is **blind review enforced at
the database layer** (row-level security): readers physically cannot fetch author
identity.

The real club is **Kennings**, Hanover College's literary journal
(kenningsliteraryjournal.com). Real submission rules were pulled from their Submissions
page on Sep 23, 2026 and live in the app (`app/src/data/genres.ts`).

---

## 2. Current status (Dec 7, 2026)

**The class deadline (Nov 24, 2026) has passed and the app is live.** What remains is the
post-course list in §13.

**Live and working:** public submission form with browser-side metadata stripping *and a
"you can't submit while signed in" gate (decision 25)*, sign-up/sign-in with role-based
landing, pending-reader approval, reader queue + detail page + ratings/notes/recusal,
editor dashboard with the six-status decision workflow, Member Manager (roles,
activate/deactivate, genre staffs, audit trail), reading assignments with staff fan-out,
CSV export, password recovery, demo access behind a build-time switch (**off in the live
build since Dec 7** — the sign-in page publishes no logins, though the two accounts still
exist), and the **letter
outbox** — the queue, the Letters panel and the Letters tab are live, and since **Dec 7**
`send-letters` is **deployed and gated** (a non-editor's token gets the database's 403; a
`dryRun` renders all five queued letters and writes nothing). Both secrets are set
(`RESEND_API_KEY`, `FROM_EMAIL=onboarding@resend.dev`) and one letter has been delivered to
the account holder's inbox; the five real letters stay `queued` on purpose, because Resend's
test sender writes only to that address. The layout holds at phone width.

**URLs:** site https://hanover-cs461.github.io/senior-project-2026-2027-Alexis-Brockway/
(including `/tutorial/`) · app at **`/app/`** under it:
https://hanover-cs461.github.io/senior-project-2026-2027-Alexis-Brockway/app/ · Supabase
project `qsynlsbltpnhzncpqerz`. The URL is repo-bound (it belongs to the `Hanover-CS461`
org), which is why a custom domain is first on the §13 list.

**Verified Dec 1, 2026** (`./scripts/acceptance.sh`, read-only, **8/8 green**): `npm test`
**130** passed, `npm run test:e2e` **21** passed, lint and `tsc -b` clean, `/`, `/app/`
and `/tutorial/` all 200, both auth probes land on the Pages app, keep-alive green. Browser
checks that day on the **deployed** app: `/app/submit?genre=fiction` at 390px shows the
signed-in gate with **0** horizontal overflow and returns the form on the same URL after
signing out; the Letters tab opens the live queue as Chief.

**Nov 19, 2026** (kept for the record): 112/112 and 19/19, the reader-approval policy
proved in Postgres (`db_is_the_gate` → `true`), a password-reset mail **reached a real
inbox and its link worked**, the two probe objects deleted, and the layout held at 390px.
The narrative is in `agent-docs/history.md`.

**Dec 7, 2026:** `send-letters` deployed and proved from outside, without a linked CLI — a
missing function answered `404 NOT_FOUND`, and now a no-token call answers `401`, an anon
token `403` *"Only an active editor may send letters."*, and the test Chief's `dryRun`
prints **5** letters (three receipts, one rejection, one acceptance) with `sent: 0`. A real
Send (no key set) answers `503` *"Mail is not configured yet."* Unit suite is now **150**
(`emailOutbox.test.ts` added). Details: `agent-docs/history.md`, `gotchas.md` §9.

**Facts worth knowing before you trust a green light:**

- **Sign-in is checked in the browser now (Dec 1, decision 26).** `lib/loginForm.ts`
  holds the Zod schemas: trimmed address that must look like one, name 1–100, password
  8–72 (bcrypt drops anything past 72 bytes). The messages sit under their own box, and
  sign-in checks *only* that a password was typed — an account made under the old
  six-character rule must still open itself. **The live password policy matches since
  Dec 1: 8 + lowercase/uppercase/digits**, set by a Management API `PATCH` and proved by
  a read-back plus a `422 weak_password` probe. Email confirmation is still OFF on
  purpose, and is flipped in the session that deploys `send-letters` and sets the Resend
  key.

- **Schema changes reach production by paste.** The Supabase CLI has never been *linked*
  on this machine (no DB password), so the order is: write the migration → commit → *user
  pastes* → push. **Edge Functions and secrets are the exception:** `--project-ref` plus a
  personal access token deploys them with no link and no Docker (§3, `gotchas.md` §9).
- **The live project is not demo-only, and it keeps growing.** **Eleven** submissions, not
  six: the six seeds, "Among Us" (`Accepted`), **"exmple 1"** (`Received`), **"Luna"**
  (`Rejected`), and two more that arrived Dec 7 — **"extra credit"** (`Received`) and
  **"extracredit"** (`Accepted`). The last four came through the public form and two went
  through the decision workflow, which is what queued the five `email_outbox` rows. Never
  treat a non-seed row as junk (decision 23). Keep personal addresses out of every doc in
  this repo.
- **The demo Chief still exists and can read `authors`** — but nothing publishes its
  password any more: `VITE_DEMO_MODE` is `false` in `app/.env.production` since Dec 7, so
  the live bundle contains neither address and `/login` shows no demo box. Deleting the
  accounts outright is #7 phase 2 and is still the gate before real manuscripts; keeping
  them alive is what lets the local suites sign in.
- **Auth email delivery is proven once, volume is not.** On Nov 19 a password-reset
  mail reached a real Gmail inbox and its link opened the change-password form on the
  deployed app; routing had already been proven. The sender is still Supabase's
  rate-limited demo mailer, so this is proof the flow works, not a mail service for a
  reading period — Resend (#8) is still the answer at volume.

**Open, and only a human can close it:** #7 phase 2 (delete the published demo accounts,
not rotate them), #8's sending half (**one** Resend `re_…` key — the deploy is done, the
`secrets set` command is in §8), and the club's DNS, which is what turns letters from "to my
own inbox" into "to a writer". Everything else that was pending on Nov 19 is done and
proved. `STATUS.md` keeps the live list with owners.

---

## 3. Environment & commands

- **Node is v22.22.1** and is on the default PATH (`/usr/bin/node`); `~/node/bin` also
  has a copy. If a fresh terminal says "node not found":
  `export PATH="$HOME/node/bin:$PATH"`.
- Repo root: `/mnt/c/Users/A3bro/senior-project-2026-2027-Alexis-Brockway` (Windows
  drive via WSL). All app commands run from `app/`.

| Command | What it does |
|---|---|
| `npm run dev` | Vite dev server (add `-- --host 0.0.0.0` so a Windows browser can reach WSL) |
| `npm run build` | `tsc -b && vite build` (a production build **fails** without `VITE_DEMO_MODE`) |
| `npm run lint` | `oxlint` (warnings only right now; must stay exit-0) |
| `npm run format` / `format:check` | Prettier; `format:check` is what CI runs (exit-1 on drift) |
| `npm test` | Vitest: unit + live anon-RLS tests. Takes ~40s, dominated by `scrub.test.ts` importing `pdf-lib` through Vite on `/mnt/c` |
| `npm run test:watch` | Vitest watch mode |
| `npm run test:e2e` | Playwright (starts/reuses the dev server on :5173) |
| `npm run db:login` / `db:link` | One-time CLI setup. **Neither has ever succeeded here** |
| `npm run db:push` / `db:push:dry` | Apply migrations to the linked project — **unavailable until `db:link` works** |
| `npx supabase functions deploy <name> --project-ref <ref> --use-api` | Deploy an Edge Function. **Works without `db:link`** — a personal access token is enough, and `--use-api` bundles server-side so no Docker. `npx supabase secrets set NAME=value --project-ref <ref>` works the same way |
| `npm run db:new -- <name>` | Create a new empty migration file |
| `npm run db:start` / `db:stop` / `db:reset` | Local stack — needs Docker, which is not installed |
| `./scripts/acceptance.sh` | **One-command deadline check**: the two suites, three live URLs, both auth probes, last keep-alive run, one verdict. Read-only; `--no-suites` skips the ~1 min of tests |

- **Database changes are code now**, but they reach production by paste. The schema
  lives in `app/supabase/migrations/` (timestamped, applied in order) and settings in
  `app/supabase/config.toml`. **Do not paste SQL into the dashboard as an experiment** —
  write a migration, commit it, and have the user paste *that*. Never edit a migration
  that has already been pasted; add a new one.
- **Credentials** live in `app/.env` (gitignored): `VITE_SUPABASE_URL` (project
  `qsynlsbltpnhzncpqerz`), `VITE_SUPABASE_ANON_KEY`. Vite inlines `VITE_*` as
  `import.meta.env.*`. The client is `app/src/lib/supabase.ts`. **Restart the dev server
  after changing `.env`** — Vite reads env only at startup.
- **The anon key is the `sb_publishable_…` format** (public by design). Never put the
  `service_role` key in the app.
- **There is ONE Supabase project, and the tests use it** (decision 12). `TEST_SUPABASE_*`
  in `.env.test` are deliberately blank, so the suites fall back to the app's project and
  Playwright reuses the app's dev server. Consequences: the two test accounts are **real
  `members` rows**, the test-Chief is a real `chief_editor` who can read `authors`, and
  **the suites must stay read-only** — there is no DELETE policy on `submissions`,
  `members`, or `assignments`, so a test that wrote a row could never clean it up.
- **Authenticated tests** read `app/.env.test` (gitignored; template is
  `app/.env.test.example`). It exists on this machine, so the authenticated suites run
  here but not in CI — a fresh clone gets 7 clean skips by design.
- **`gh` needs the `workflow` scope** to touch `.github/workflows/`:
  `gh auth refresh --hostname github.com --scopes workflow` prints a device code and
  polls. Device codes expire in ~15 minutes; `gh auth status` shows granted scopes.
- **Git identity is set** repo-local: `Alexis Brockway
  <155980055+Alexis-Brockway@users.noreply.github.com>`.
- **`gh` is authenticated as Alexis-Brockway**, but `gh issue view` errors on this repo
  ("Projects (classic) is being deprecated"). Use
  `gh api repos/Hanover-CS461/senior-project-2026-2027-Alexis-Brockway/issues/<n>`.

### Dev-server gotchas (WSL)

- **Vite's watcher is unreliable on `/mnt/c`**, so the browser can keep showing STALE
  code. Diagnose with a cache-busting curl:
  `curl -s "http://localhost:5173/src/pages/<File>.tsx?t=$(date +%s)" | grep <symbol>`.
  If the server is current but the browser is stale, **close the tab and open a fresh
  one** (plain Ctrl+Shift+R often isn't enough).
- **The watcher misses `/src/index.css` too.** A CSS edit that changes nothing on
  screen is usually the stale server, not a bad selector: restart by port and re-fetch
  with `?t=$(date +%s)` before believing it. This bit during the Nov 19 mobile fix.
- `nohup npm run dev &` from a shell tool call does not always survive; if the log stops
  at `> vite` and nothing listens on 5173, start it with the tool's background mode
  instead of retrying the same `nohup`.
- Do **not** `pkill -f vite` from the tool (it matches the shell's own command line and
  hangs). Kill by port: `PID=$(ss -tlnp | grep 5173 | grep -oP 'pid=\K[0-9]+' | head -1);
  kill $PID`.
- Restart detached with `nohup npm run dev > /tmp/opencode/vite.log 2>&1 &`, then verify
  via curl before telling the user it's live.
- **Playwright reuses an existing server on :5173** unless `CI=1` or a separate test
  project is configured (`TEST_SUPABASE_URL`); then it boots its own.

---

## 4. Repository layout

| Path | Status | Contents |
|---|---|---|
| `AGENTS.md` | **Current** | This file |
| `README.md` | **Current** | The repo front door for a human or a grader: what it is, live URLs, how to build, what is left |
| `STATUS.md` | **Current** | Dated one-page human summary |
| `agent-docs/` | **Current** | `gotchas.md`, `history.md`, `decisions.md` — the long tail of this file |
| `app/` | **The app** | React + Vite + TS submission manager |
| `app/src/pages/` | Current | HomePage, GenrePage, GenreRulesPage, SubmitPage, LoginPage, ForgotPasswordPage, ResetPasswordPage, ReaderQueuePage, ReaderSubmissionPage, EditorDashboardPage, EditorSubmissionPage |
| `app/src/components/` | Current | `RequireAuth.tsx` (route guard), `MemberManager.tsx` (staff admin), `ExportPanel.tsx` (CSV export), `LetterOutbox.tsx` (the Letters panel and tab), `DemoAccessBox.tsx` (the only module holding the published demo logins), `PasswordField.tsx` (input + Show/Hide toggle) |
| `app/src/lib/` | Current | `supabase.ts` (client + `authLinkError`), `auth.tsx` (`useAuth`/`memberLoading`/recovery flag), `appUrl.ts`, `authLink.ts`, `roles.ts`, `staffs.ts`, `assignments.ts`, `statuses.ts`, `membership.ts`, `loginForm.ts` (the sign-in/sign-up rules, cited by decision 26), `csv.ts` + `exportData.ts`, `download.ts`, `outbox.ts` + `emailOutbox.ts` (letter kinds, queue, send invoke), `demoAccounts.ts`, `demoMode.ts`, `scrub.ts` |
| `app/src/data/` | Current | `genres.ts` (real Kennings rules — source of truth), `members.ts` (roles + types) |
| `app/supabase/migrations/` | **Canonical** | Versioned schema (tables, functions, RLS, storage, audit) |
| `app/supabase/seed.sql` | Current | Six sample submissions + authors (`on conflict do nothing`), applied to the live project |
| `app/supabase/demo-reset.sql` | Current | Paste-to-undo for a vandalised demo (see §7) |
| `app/e2e/` | Current | Playwright specs: public submission, blind review, editor gating, authenticated roles, password recovery, password toggle, sign-in validation (asserts a made-up address sends **zero** requests), metadata scrubbing |
| `app/supabase/tests/rls.test.sql` | Current | pgTAP policy tests (needs Docker) |
| `app/supabase/functions/` | **Current** | `send-letters/` — the only code that holds the Resend key: drains `email_outbox`, `dryRun` previews the text. Setup in its `README.md`. Upload routing still planned |
| `docs/` | **Live site** | Jekyll site deployed to GitHub Pages; `index.md` links the app at `/app/` |
| `scripts/acceptance.sh` | Current | The deadline check in one command: suites, live URLs, auth probes, keep-alive, one verdict (read-only) |
| `.github/workflows/ci.yml` | Current | Every push/PR: `npm ci` → format check → lint → production build → unit suite → asserts the demo logins are absent from `dist/`. Does **not** run Playwright (see the comment at the top of the file) |
| `.github/workflows/jekyll-gh-pages.yml` | Current | Deploys `docs/` + the built app to Pages on `main` |
| `.github/workflows/keep-alive.yml` | Current | Pings the Supabase REST API every 3 days so the free tier never pauses |
| `docs/handoff.md` | Live | One page for the club: what they inherit, the pause ritual, the reset lever |
| `docs/404.html` | Current | Pages fallback: bounces `/app/*` deep links back into the SPA |
| `brainstorm.md`, `features.md`, `proposal*.md` | Historical | Original idea material (old stack; kept, not authoritative) |
| `tutorial-study-guide.md` | Gitignored | Private class cheat sheet — never stage/push |

---

## 5. Stack (locked — do not re-litigate)

| Piece | Role | Notes |
|---|---|---|
| React 19 + Vite 8 + TypeScript | Frontend SPA | routed with react-router-dom v7 |
| React Hook Form + Zod | Forms + validation | used by the submission form |
| Supabase | Postgres + Auth + Storage + Edge Functions | project `qsynlsbltpnhzncpqerz` |
| Supabase RLS | Blind-review enforcement | readers have NO policy on `authors` |
| Supabase Edge Function | The only server-side code | upload routing / email (planned) |
| Resend | Transactional email | auth mail, decision letters (planned) |
| Vitest + Playwright | Testing | Vitest in CI; Playwright locally only (needs a dev server + browsers) |
| fflate + pdf-lib | Scrubbing metadata out of uploads | `pdf-lib` is a lazy ~176 kB chunk, fetched only for a PDF |
| Prettier | Formatting | `.prettierrc.json`: no semicolons, single quotes, 80 columns — `format:check` gates CI |
| oxlint | Linting | `npm run lint` |
| GitHub Pages | Hosting | free, no new accounts; app at `/app/`, **not** the site root |

**Why this stack (settled):** scale is tiny (200–300 subs/season, ~20 staff), so the
real criteria are "fewest moving parts after graduation" and "fastest to build."
Prisma was dropped (service role bypasses RLS, contradicting the security story);
Next.js was dropped for React + Vite (login-gated, no SEO need).

---

## 6. Data model & the security core

The security story **is** the project. RLS + a separate `authors` table means a reader
cannot read identity even by calling the database directly.

**Tables** (`app/supabase/migrations/`):

- `submissions` — `id, title, genre, status, decided_at, hanover_student,
  manuscript_path, created_at`. **No author identity here** (readers may read this) —
  which is why `manuscript_path` is `<uuid>/manuscript.<ext>` and never the author's
  filename. Two check constraints make the workflow structural:
  `submissions_status_check` limits `status` to the six ladder values, and
  `submissions_decided_at_matches_status` requires a decision and its timestamp to travel
  together — so `set status = 'Accepted'` without `decided_at` is **rejected by
  Postgres**, not merely hidden by the UI.
- `authors` — `id, submission_id (unique FK), name, email, mailing_address, bio,
  created_at`. Readers have **no** policy → blind.
- `members` — `id, user_id (FK auth.users, unique), email, name, role, active, staffs,
  created_at`. Roles are **snake_case**: `reader`, `staff_editor`, `editor`, `co_editor`,
  `chief_editor`, `advisor`. `staffs` is a `text[]` of genre slugs (`fiction`, `poetry`,
  `creative-nonfiction`, `visual-arts`), constrained by `members_staffs_known`; `{}`
  means general staff. It labels people and never gates work.
- `member_audit` — `actor_id, target_user_id, action, old_value, new_value, created_at`;
  written by a trigger on `members` update.
- `assignments` — `id, submission_id (FK), reader_id (FK auth.users), assigned_by,
  created_at`, with `unique (submission_id, reader_id)`. One row = "this reader is
  expected to read this piece". A staff-wide assign is a fan-out of rows, not a second
  kind of record. Readers read their own rows, the chief reads all, and **only the chief
  writes**. No `week_of` column on purpose.
- `email_outbox` — `id, submission_id (FK), kind, status, queued_at, sent_at, attempts,
  last_error`, with `unique (submission_id, kind)`. One row = "this writer is owed this
  letter", and the duplicate key is how a second letter of the same kind is refused.
  `kind` admits only `received` / `accepted` / `rejected` — **Hold sends nothing** — and
  `status` / `sent_at` travel together, the same shape as a decision. **No recipient
  column:** the address is read from `authors` at send time, so a leaked row leaks no
  identity. Editors queue and withdraw *unsent* rows; there is **no UPDATE policy at all**,
  so only the Edge Function with the service role marks one sent. The receipt is written by
  a `security definer` trigger on `authors`, because anon must never have INSERT on a mail
  queue (decision 24). Live since Nov 19; two rows are queued and nothing has been sent.

**Helper functions** (all `security definer`): `member_count()`, `is_active_member()`,
`is_editor()` (any editor role, active), `is_chief_editor()` (active chief only).

**Key policies:**

- anon may INSERT submissions/authors (public form) and upload to Storage; anon has
  **no** SELECT on anything.
- active staff may SELECT submissions and download manuscripts; editors may UPDATE
  submissions and SELECT authors.
- members may INSERT their own row once — role `reader` **with `active = false`**, or
  `chief_editor` **with `active = true`** only when `member_count() = 0` (the bootstrap
  rule, which must stay active or a fresh project could never be bootstrapped). Since
  `20261117000000`, `active` also **defaults** to `false`, so the policy is what makes
  pending-reader a rule rather than a convention: a hand-rolled insert claiming
  `active = true` is refused.

**Revocation is immediate:** `is_editor()`, `is_active_member()`, and `is_chief_editor()`
all check `active`, so deactivating a member cuts access on the next request without
touching their token. The same check is what makes a new sign-up harmless.

### Hard-won lesson: insert-without-read-back

A role with only an INSERT policy cannot read back the row it just inserted (RETURNING
is refused). The public form avoids `.insert().select().single()` by generating the
`submission_id` with `crypto.randomUUID()` in the browser and inserting an explicit id.
(Members can read their own row, so `joinClub`'s insert-with-return is fine.)

---

## 7. Conventions & gotchas

The full list is **`agent-docs/gotchas.md`**, grouped as: the live database and how
changes reach it / auth, email and links / keys and what is public on purpose / uploads
and metadata / executable content / testing / UI states that read as bugs / docs and the
deploy pipeline / frontier operations. Read it before touching auth, uploads, or tests.

### The eight that bite in the first hour

1. **Paste the migration before pushing code that reads a new column.** PostgREST answers
   `42703 column … does not exist`, which blanks the page. The paste is manual, the push
   is not — so: write → commit → *user pastes* → push. The CLI has never been *linked*
   (no DB password), so a migration has no shortcut — but `functions deploy` and
   `secrets set` do, with `--project-ref` plus a personal access token (§3, §8 #8).
2. **A dashboard "Saved" is not saved until something outside the dashboard proves it.**
   The Site URL reported success twice while the project kept `localhost:3000`. The proof
   is the invalid-token probe in `gotchas.md` §2 — one request, no email.
3. **Anything that routes on the role must wait for `memberLoading`.** `member` is null
   both before the lookup finishes and for a session with no `members` row, so a page
   reading `member?.role` during that gap sees a reader and mis-routes an editor.
4. **The test suites are read-only by design.** No DELETE policy on `submissions`,
   `members`, or `assignments`; anon cannot delete Storage objects. A spec that presses
   Submit or Assign leaves a permanent row in the project a grader looks at.
5. **A published credential must be absent from the bundle, not hidden in the UI.** All
   demo logins live in `DemoAccessBox.tsx` behind `DEMO_ACCESS_ENABLED`; a
   `VITE_DEMO_MODE=false` build greps 0. A hidden box is still a published password.
6. **Storage uploads must not use `x-upsert`.** Anon has INSERT and deliberately no
   UPDATE on `storage.objects`, so an upsert 403s.
7. **`manuscript_path` never carries the author's filename.** It is
   `<uuid>/manuscript.<ext>`; readers can read `submissions`.
8. **Auth email is a demo mailer.** Rate-limited and spam-prone — delivery is proven
   (Nov 19, one real inbox), volume is not; the `@example.com` accounts have no inbox,
   so the round trip is checked by hand. The emergency lever is the SQL password reset in
   `gotchas.md` §2.

### Other conventions worth repeating here

- **The public form is the anonymous door.** `submissions`, `authors` and the
  `manuscripts` upload are granted **`to anon` only**, so a tester who is still signed in
  gets `42501` (and the table-less Storage message first). That refusal is correct — do
  not widen the policies to `authenticated` — and since Dec 1 `/submit` says *"You can't
  submit while signed in"* with one button that signs out and returns the same URL. Test
  the form in a private window. Full entry: `gotchas.md` §7.
- **The rules live in `lib/loginForm.ts`, and sign-in checks almost nothing.** One Zod
  schema pair, used by `/login` and the reset form: a trimmed address that must look like
  one, name 1–100, password 8–72. Sign-in checks only that a *password was typed* — an
  account made before the rule changed must still open itself, so do not tighten
  `signInSchema`. The matching database caps are in
  `20261201000000_member_text_limits.sql`, and `joinClub` clamps the name rather than
  letting the CHECK refuse the insert (a refused insert would leave the account with no
  member row at all).
- **A member cannot edit their own `role` or `active`.** Decision 27, enforced by the
  `members_guard_self_change` trigger (`20261201010000`). The Staff tab shows your own row
  as text with the reason; any future "edit my profile" feature must stay off those two
  columns or it will hit *"You cannot change your own role…"*. Own staff-*chips* are still
  editable — that is the whole reason the rule is a trigger and not a policy.
- **A CSV is executable content.** Exported cells get an apostrophe prefix when they
  start with `=`, `+`, `-` or `@` (`escapeCell()` in `lib/csv.ts`).
- **A `<select>` is not a safe control for an irreversible action** (a wheel-scroll
  changes it), which is why decisions are buttons behind a `window.confirm`.
- **Readers must not see the outcome.** All three decision states read "With editors" to
  a reader (`readerStatus()` in `statuses.ts`), and a test asserts the word never leaks.
- **A demo reset must restore the demo.** `demo-reset.sql` re-seeds a rating, roles,
  genre staffs, and one assignment — a demo that only deletes looks broken.
- **`demo-reset.sql` touches seed UUIDs only.** Non-seed rows are real people's data
  (decision 23); an untidy demo beats a deleted manuscript.
- **A new sign-up is a pending stranger**, and the UI has to say so rather than showing
  an empty queue.
- **Genre staffs are labels, not a gate.** Nothing filters a queue on `staffs`.
- **`status` and `decided_at` travel together** or Postgres refuses the write.
- **The app is opened on phones.** Until Nov 19 there were no media queries at all and
  the nav hung 30px off a 390px screen; check any new page at phone width, and use
  `docs/assets/reader-queue.png` as the reference for what it should look like.
- **A failed SQL paste rolls back and looks like nothing happened** — re-read the first
  error instead of pasting again.
- **OWASP Top 10** is the security checklist; **broken access control** is this
  project's primary risk (the whole product is a permission boundary).

---

## 8. Open work (GitHub issues)

Repo: `Hanover-CS461/senior-project-2026-2027-Alexis-Brockway`.

- **#5 — Require an editor to approve a reader before the queue opens.** **CLOSED
  Nov 19.** Phase 1 shipped Nov 17 (`20261117000000_reader_approval.sql`): `active`
  defaults to `false`, the join policy refuses a self-insert claiming otherwise, the
  bootstrap chief branch stays active, and `RequireAuth` explains the wait. The policy
  was then pasted and proved: `pg_policies` reports `with_check` containing
  `active = false` (`db_is_the_gate` → `true`), so a hand-rolled sign-up cannot
  self-approve. Approval is the Chief Editor's alone by decision 19 — which is also why
  an "any editor approves" variant would need the `members` SELECT policy widened.
- **#6 — Reading assignments.** *Phase 1 shipped Nov 18*: `assignments`, the Reading
  panel on `/editor/:id`, staff fan-out, the *Assigned to you* box, and recusal surfacing
  as "needs reassignment". **Still open:** reading weeks/scheduling, per-reader workload
  counts, and the read-only-suite problem (creating an assignment is a write, so the
  browser tests assert the panel renders but never press Assign).
- **#7 — Take the published demo logins out before a real reading period.** *Phase 1
  shipped Nov 17* (`VITE_DEMO_MODE`, §7); **on Dec 7 the live build was flipped to
  `VITE_DEMO_MODE=false` at the owner's request**, so `/login` publishes no demo logins and
  the bundle greps 0 for both addresses (the dev server still shows the box, which is what
  the local suites use). **Phase 2 is the gate:** the demo accounts must
  be **deleted** — not rotated, because the passwords are in git history.
  `member_audit.target_user_id` is `references auth.users(id)` without `ON DELETE
  CASCADE`, so audit rows naming a demo user must be removed first.
- **#8 — Send real email.** *Phase 0* is Resend as Supabase Auth's SMTP (the
  `[auth.email.smtp]` block is already commented into `config.toml`) — blocked on the
  club's DNS for SPF/DKIM. The built-in mailer *does* deliver (proved Nov 19 to one real
  inbox, link and all), so this is now about volume and spam placement rather than a
  broken flow.
  *Phase 1 shipped Nov 20, and is live as of Dec 1*: `20261120000000_email_outbox.sql`
  (table + RLS + the receipt trigger), `send-letters` Edge Function, the Letters panel on
  `/editor/:id`, and a Letters tab on the dashboard. A receipt is queued on submit,
  **Accepted and Rejected queue a letter, Hold queues nothing** — `email_outbox.kind`
  refuses `'hold'`, so that is a database rule. Deciding and sending stay separate acts,
  which is what lets an undo withdraw an unsent letter (the one narrow DELETE policy in
  the schema: unsent rows only). The function holds the only Resend key and asks
  `is_editor()` with the *caller's* token before the service-role client exists.
  **The migration is pasted and proved from outside:** the API went `PGRST205` → a real
  table, an anon INSERT answers `42501`, the test chief reads `[]`, and the deployed
  Letters tab says *Nothing waiting to go out*. The receipt trigger can only be proved by
  a real submission, so a new submission should appear there as `received`.
  **Deployed, keyed, and one letter delivered (all Dec 7).** `npx supabase functions deploy
  send-letters --project-ref qsynlsbltpnhzncpqerz --use-api` succeeded with a personal
  access token and no `db:link`/Docker, and it was proved from outside: no token → `401`,
  anon token → `403` *"Only an active editor may send letters."* (the `is_editor()` gate),
  and the test Chief's `{"dryRun": true}` rendered **5** letters with `sent: 0`. Then
  `RESEND_API_KEY` + `FROM_EMAIL=onboarding@resend.dev` were set and read back, and one
  acceptance letter was delivered to the account holder's inbox through Resend, so the
  sender itself works.
  **What is left is not code:** Resend's test sender writes **only** to the account holder
  (`brockwaya27@hanover.edu`), so the five queued letters — addressed to other people —
  must stay `queued` until `kenningsliteraryjournal.com` is verified in Resend (SPF/DKIM,
  i.e. the club's DNS). Pressing Send now would get a `403` per letter and burn an
  `attempts` count. To prove the button meanwhile: submit one throwaway piece with that
  same address, then **Send now** on it (scoped by `submissionId`). Also open: the texts
  are drafts in a CW-major's voice, the suites never press Send, and the key pasted into
  chat should be rotated once the flow is confirmed.

  **The Dec 7 failure worth remembering** (full entry: `gotchas.md` §9): the button said
  *"Failed to send a request to the Edge Function"*, which sounds like a network outage and
  was a function that did not exist. The gateway's `404` to the CORS preflight omits
  `content-type`, so the browser cancels before any response can carry a status to the
  app. `describeInvokeError()` now says *"the likeliest cause is that it has not been
  deployed"* for that shape, and `emailOutbox.test.ts` pins it.

**Shared blocker (#6, #7 phase 2):** an assignment and an account deletion are both
*writes*, and the suites are read-only. Decide the throwaway-account / cleanup strategy
once and it unblocks both. (#5's approval was the third; it is done — the user clicked
Activate, which is why the `member_audit` row names a real chief and not the demo.)

**Loose ends that need the user's hands, not an agent's:** orphan test uploads in the
`manuscripts` bucket (no delete policy, not even for the chief); one orphan auth user
with no `members` row (needs a service-role key); and, after the deadline, scoping the
Advisor role and author-reveal timing.

**New, Dec 1 — sign-in hardening (no issue number; decision 26).** Shipped in the app:
`lib/loginForm.ts` schemas, inline messages, `PasswordField` errors outside the label,
the same rule on the reset form, `joinClub` clamping, and `e2e/login-validation.spec.ts`.
**Both migrations are pasted and proved from outside** (see below); one item still needs
your hands:

1. **Flip email confirmation** (`enable_confirmations`) in the same session as #8's
   Resend key, so the link actually reaches a stranger. Not before: a Chief cannot
   approve an unconfirmed account.

**Proved Dec 1, with the deployments' own test chief and no lasting write:**

- `20261201010000_member_self_change_guard.sql` — a self-demotion `PATCH` answers
  **403** *"You cannot change your own role or deactivate yourself. Another Chief Editor
  has to do it."*
- `20261201000000_member_text_limits.sql` — a 101-character name answers **400 / 23514**
  naming `members_name_length`; a 262-character email answers the same for
  `members_email_length`. Both rows were left unchanged.
- The first attempt at the text-limits paste **had not landed**, and only the 101-character
  probe caught it: `204`, name changed, restored by hand. That is `gotchas.md` §1's
  "a failed paste rolls back and looks like nothing happened" — the second time this repo
  has paid for it. **Verify a schema paste by making it refuse something**, not by the
  editor's "Success".

**Done Dec 1:** the live password policy is now **8 + lowercase/uppercase/digits**
(`password_min_length`, `password_required_characters`), set by a Management API `PATCH`,
proved by an independent read-back and by a `422 weak_password` signup probe that could not
create a row. The recipe, and the field-name trap that made the first attempt a silent
no-op, are in `gotchas.md` §2.

Issues **#1–#5 are closed**; their narratives are in `agent-docs/history.md`. What is
left is #6's remainder, #7 phase 2, and #8.

---

## 9. Decision history (one line each)

Numbers are stable and cited from code — full reasoning in `agent-docs/decisions.md`.

1. Ruled out AI story generators; wanted "English as a whole."
2. Chose the lit-journal manager over a close-reading room or scansion instrument.
3. **Scope: one club, not a platform** — hardcode their workflow.
4. Stack simplified to React + Vite + Supabase + Resend + a static host.
5. Prisma dropped (service role bypasses RLS); Next.js dropped (no SEO need).
6. **The security story is the project:** RLS + a separate `authors` table.
7. Kennings is the real club.
8. The app lives in `app/`, separate from `docs/`.
9. Supabase project created Sep 24; anon key is `sb_publishable_…`.
10. Auth = in-app self sign-up; the first member becomes Chief Editor via RLS.
11. Insert-without-read-back → client-generated UUIDs.
12. **One database for app and tests** — so the suites must stay read-only.
13. **Decisions are an act, not a label** — confirm, `decided_at`, explicit undo.
14. **Readers do not see the outcome** — all decisions read "With editors."
15. **No secret key in the app** — only ever the RLS boundary.
16. **Metadata is stripped in the browser, at intake** (Nov 12), not in a function.
17. **The stored object name is generic on purpose** (`<uuid>/manuscript.<ext>`).
18. **Demo access is a build-time decision** (Nov 17) — absent from the bundle, not
    hidden.
19. **Approval is the Chief Editor's; a new account is pending by default** (Nov 17).
20. **A demo reset must reset *to* something**, not just delete (Nov 17).
21. **A staff team is a label, not a permission** (Nov 17).
22. **An assignment is one reader, one manuscript, and only the chief hands it out**
    (Nov 18).
23. **A real submission outranks a tidy demo** (Nov 19) — "Among Us" stays `Accepted`
    because a destructive cleanup of a real writer's row is worse than an untidy demo.
24. **A letter is queued, not sent; Hold says nothing** (Nov 20) — deciding earns a row
    in `email_outbox`, pressing Send is a separate act so an undo can still withdraw it,
    and `kind` refuses `'hold'` because Hold is a delay, not an answer.
25. **The public form is the anonymous door, and the page says so** (Nov 19) — a signed-in
    tester is refused by all three `to anon` policies, so `/submit` explains it and offers
    a sign-out button. Widening them to `authenticated` was rejected: it grants nothing new
    and makes "a writer" mean nothing.
26. **A box is not a fence** (Dec 1) — the form checks what the database checks (trimmed
    address, name 1–100, password 8–72 via `lib/loginForm.ts`), and neither can prove an
    address is real. Sign-in checks only that a password was typed, so old accounts still
    open; email confirmation waits for the Resend key rather than locking real readers out.
27. **You cannot change your own role** (Dec 1) — a Postgres trigger, not a greyed-out
    dropdown, refuses a changed `role` or `active` on your own row. Zero active chiefs
    cannot be repaired from the app (the bootstrap rule needs an empty table), which is why
    it lives in the database; a staff-*chip* edit on yourself is still allowed.

---

## 10. Working with the user

- CS major **double-majoring in English / Creative Writing**; strong JS/TS from
  coursework, but auth/deploy/RLS/deliverability are NEW.
- **Plain language first. Analogies before jargon** (kitchen/food, ID cards, door keys).
  One decision at a time; avoid big option dumps and large tables.
- The stack must stay simple — the club inherits it after graduation. When they say
  "smaller," they mean it.
- They want features **visible/clickable ASAP**; fake data beats waiting for the DB.
- They happily **paste SQL into the Supabase SQL Editor**, but dislike clicking through
  the dashboard UI — prefer a script or do it in the app.
- **A dashboard change they report as "saved" may not be saved — confirm it from the
  outside before building on it.** When they must touch a multi-field dashboard page,
  give the exact string, say what the screen should look like, and give them a **check
  step that proves the save landed** (refresh and re-read the field) — then verify it
  yourself.
- **Prefer a credential + API call over a dashboard walkthrough** when the page has
  bitten them before. A short-lived Personal Access Token lets the agent set the same
  values with one `PATCH` and prove it.
- **Step-by-step:** hand them one step, wait for "done," then the next.
- **Prefer doing it over asking them to.** They will say "just do it" or "do the
  preferred" — so pick a sensible default, execute it, and report what changed. Only
  surface a step when it genuinely requires *their* hands (a click in their signed-in
  browser, a SQL paste, or a credential only they hold), and say plainly which of those
  it is and why the agent can't do it.
- **They ask sharp security questions** ("how do you use the key without putting it in
  the public repo?"). Answer with the concrete evidence — grep the tree and git history,
  show the check's output — rather than reassurance.
- **They ask for the handoff file to be updated at the end of a work session** ("add
  everything to the agents file"). Treat the docs as a deliverable: update status,
  gotchas, decisions, and the plan in the same breath, including anything still pending,
  so the next agent does not repeat the investigation. Keep `AGENTS.md` short and put the
  narrative in `STATUS.md` / `agent-docs/history.md`.
- If the browser "isn't showing" edits, restart by port (§3) and confirm via curl before
  saying it's live.

---

## 11. Glossary (the ones you will use constantly)

- **Anon / publishable key** — the public "door key" baked into the frontend; grants
  nothing by itself.
- **Login token** — the "ID card" a staff member gets at login; carries their role;
  checked by RLS on every request.
- **RLS** — database rules deciding what each role can read; makes blind review
  structural.
- **Blind review** — readers see title/genre/manuscript only, never author.
- **Signed URL** — a temporary, time-limited link to a private Storage file.
- **Bootstrap chief editor** — the RLS policy that lets the FIRST sign-up become Chief
  Editor (`member_count() = 0`).
- **Recusal** — a reader who knows the author locks their vote; the average is computed
  over voters only.
- **Pending reader** — a member row with `active = false`: the account exists, they can
  sign in, and they can read nothing until the Chief Editor activates them.
- **Genre staff** — a team label on a person; changes nothing they may open.
- **Assignment** — one row saying "this reader is expected to read this manuscript";
  chief-only, and *Assigned to you* is a highlight, not a fence.

The full glossary (roles ladder, insert-without-read-back, Edge Function, Marp, …) is in
`agent-docs/decisions.md`.

---

## 12. Key sources

The proposal's full citation list lives in `docs/proposal.md`. The four an agent actually
needs:

- Supabase docs (RLS, Auth, Storage): https://supabase.com/docs
- Vite (env, `base`, build): https://vite.dev
- Resend (email, domain verification): https://resend.com/docs
- OWASP Top 10 (broken access control): https://owasp.org/Top10/

---

## 13. Plan — after the Nov 24 deadline (as of Dec 1, 2026)

The class deadline has passed with the app live at the URL in §2. Everything below is
post-course work, in the order that matters.

1. **Finish the letters (#8 phase 1).** Table, RLS, trigger, panel, tab, function, secrets
   and one delivered letter are all done (Dec 7). The remaining piece is Resend verifying
   `kenningsliteraryjournal.com` — the club's DNS — after which the five queued letters can
   go out for real. Meanwhile prove the button on a throwaway submission whose author is
   the Resend account holder, and use **Send now** (scoped) rather than the queue-wide Send.
2. **Delete the demo accounts (#7 phase 2)** — a gate before a real reading period, not a
   cleanup: the published Chief can read `authors` and the passwords are in git history, so
   the accounts must be **deleted**, not rotated. `member_audit.target_user_id` has no
   `ON DELETE CASCADE`, so audit rows naming them go first.
3. **Custom domain — the change that actually matters.** The app currently lives at a URL
   owned by the `Hanover-CS461` org, which will not outlive the course. Kennings already
   owns `kenningsliteraryjournal.com`, so `app.kenningsliteraryjournal.com` is a DNS
   record, not a purchase: add a `CNAME` file to the published site, point DNS
   `CNAME` → `hanover-cs461.github.io`, set the domain under repo → Settings → Pages and
   tick **Enforce HTTPS**, then update `config.toml`'s `site_url` +
   `additional_redirect_urls`, the README, and the live URLs in §2 above. **Blocker:**
   access to Kennings' DNS. Without it, design around the `github.io` URL rather than
   planning for a domain.
4. **Real email properly (#8 phase 0).** Resend as Supabase Auth's SMTP once the domain is
   verified — SPF/DKIM on the same DNS as item 3 — which also turns password recovery from
   "works in a demo" into "works". **Flip `enable_confirmations` in that same session**
   (decision 26): it is the only real "is that address real" check, and it waits for a
   mailer that reaches a stranger.
5. **Transfer the repo** to a Kennings org so the code outlives the course. The Pages URL
   changes on transfer, which is exactly why the domain comes first.
6. **Only then consider a different host.** Netlify or Cloudflare Pages would skip the
   `404.html` hack (native SPA rewrites) and let the app build in its own pipeline — a
   maintainability win, paid for with an account. Do **not** move the app to the site
   root: that breaks the existing proposal link.
7. **Join-with-a-code** instead of open self-signup (the remainder of #1), and reading
   weeks / workload counts for #6.

**Already decided, do not reopen** (reasoning in `agent-docs/decisions.md`): metadata is
stripped in the browser at intake (#16), the stored object name is generic (#17), demo
access is build-time (#18), approval is chief-only and pending-by-default (#19), staffs
are labels and assignments are chief-only highlights (#21, #22), and the public form stays
anonymous — a signed-in member is told to sign out rather than have the policies widened
(#25).

**Hosting never fixes the free-tier pause** — that stays the keep-alive cron's job. The
cron itself dies after 60 days of repository inactivity; any commit restarts it.
