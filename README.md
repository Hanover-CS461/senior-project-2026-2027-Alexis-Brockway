# Kennings Submission Manager

A submission manager for **Kennings**, Hanover College's literary journal. It
replaces the paid platform the club was using (Submittable) and runs the whole
editorial workflow — intake, blind review, reader notes, and decision letters — at
essentially zero cost.

Built as a CS senior project (2026–2027). Scoped to **one club**, not a platform,
which is what made it finishable in a semester.

| | |
|---|---|
| **The app** | https://hanover-cs461.github.io/senior-project-2026-2027-Alexis-Brockway/app/ |
| **The site** (proposal, tutorial, slides, club handoff page) | https://hanover-cs461.github.io/senior-project-2026-2027-Alexis-Brockway/ |
| **Status** | [`STATUS.md`](STATUS.md) — what is live, verified, and left |
| **Agent/handoff notes** | [`AGENTS.md`](AGENTS.md) — read this first if you are picking the project up |

---

## The idea

**Blind review is enforced by the database, not the interface.**

Author identity lives in its own table (`authors`), and readers have **no row-level
security policy on it at all**. A reader cannot learn who wrote a piece even by
calling the API directly with their own login token — Postgres refuses. Nothing in
the UI is hiding it; there is nothing to hide with.

| Who | Submissions | Author identity | Manage staff |
|---|---|---|---|
| Anonymous writer | insert only | insert only | no |
| Reader (approved) | read | **no policy — impossible** | no |
| Editor and up | read + decide | read | no |
| Chief Editor | read + decide | read | yes |

A new sign-up is a **pending reader**: the account exists, but it can read nothing
until a Chief Editor activates it. That is a database default, not a screen.

---

## Try it without an account

1. Open the app and pick a genre as a writer — the submission form needs no login.
2. Sign up on the sign-in page. You will land on a "waiting for approval" screen;
   that is the real behaviour, not a bug.
3. An editor can raise your role from the **Staff** tab.

The published demo logins were removed from the live build on Dec 7, 2026
(decision 18, issue #7). The two demo accounts still exist in the database but
nothing publishes their passwords any more.

---

## Running it locally

Requires **Node 22**.

```bash
cd app
npm install
npm run dev -- --host 0.0.0.0     # --host so a Windows browser can reach WSL
```

Open http://localhost:5173/.

Credentials come from `app/.env` (gitignored). A fresh clone can copy
`app/.env.production`, which holds the project URL and the **publishable** key —
both public by design, since Vite inlines them into the bundle anyway. RLS is what
protects the data. **Never put a `service_role` key in this app.**

A production build **fails without `VITE_DEMO_MODE`** set — that switch is how the
demo passwords are kept out of a live bundle.

### Commands

All app commands run from `app/`.

| Command | What it does |
|---|---|
| `npm run dev` | Vite dev server |
| `npm run build` | `tsc -b && vite build` |
| `npm run lint` | `oxlint` (warnings only; must stay exit 0) |
| `npm test` | Vitest: unit tests + live RLS boundary tests (~20 s) |
| `npm run test:e2e` | Playwright, drives the real UI in Chromium |
| `npm run db:new -- <name>` | Create a new timestamped migration |
| `npm run db:push` | Apply migrations to the linked project (needs `db:link`) |

`./scripts/acceptance.sh` runs the whole check in one command: both suites, the
three live URLs, both auth probes, the last keep-alive run, and one verdict. It is
read-only.

### Database changes

The schema is **code**: `app/supabase/migrations/`, applied in order. Never edit a
migration that has already been applied — add a new one.

---

## Testing

**150 unit tests in 16 files, plus 8 browser spec files** (Dec 7, 2026).

The unit suite covers the logic that has rules: the login and sign-up schemas,
metadata scrubbing, CSV escaping and formula injection, the status ladder, staff and
assignment helpers, CSV export, and the letter outbox. Two of those files query the
**live** database to prove the RLS boundary from the outside — that is the claim the
whole project rests on, so it is checked against the real database rather than a mock.

The browser suite covers public submission at phone width, blind review, editor
gating by role, password recovery, the password toggle, sign-in validation, and
metadata scrubbing.

**What is not tested, and why:** the suites share the app's single database
(decision 12), and the schema has no `DELETE` policy on `submissions`, `members` or
`assignments` — so a test that pressed *Submit* or *Assign* would leave a permanent
row in the project a grader looks at. The browser tests therefore assert that write
panels *render* without ever pressing the button. That is a deliberate trade, not an
oversight.

---

## Layout

| Path | What is there |
|---|---|
| `app/` | The React + Vite + TypeScript app — [`app/README.md`](app/README.md) has the detail |
| `app/src/pages/` | One file per screen (submit, login, reader queue, editor dashboard…) |
| `app/src/components/` | Reusable pieces: route guard, staff manager, CSV export, letters panel |
| `app/src/lib/` | Logic kept out of the screens, and tested on its own |
| `app/src/data/` | The real Kennings submission rules, and the role definitions |
| `app/supabase/migrations/` | The canonical schema: tables, functions, RLS, triggers |
| `app/supabase/functions/` | `send-letters` — the only server-side code, and the only holder of a mail key |
| `app/e2e/` | Playwright specs |
| `docs/` | The Jekyll site deployed to GitHub Pages |
| `agent-docs/` | The long tail: every gotcha, the history, the 27 decisions and their reasoning |
| `scripts/acceptance.sh` | The one-command deadline check |

---

## How it is built

React 19 + Vite + TypeScript, Supabase for Postgres, auth, file storage and one
Edge Function, Resend for email, GitHub Pages for hosting. Tests are Vitest and
Playwright; linting is `oxlint`.

Two choices are worth knowing early, because they explain a lot of the code:

- **No `service_role` key in the client, ever** (decision 15). The browser holds
  only the publishable key, which grants nothing by itself. Every read and write goes
  through RLS, so the security story and the app share one boundary instead of two.
- **Metadata is stripped in the browser, at intake** (decision 16). A PDF or DOCX
  can carry the author's name in its properties; `lib/scrub.ts` removes it before the
  file is uploaded, and a file whose metadata cannot be read stops the submission
  rather than quietly breaking the blind-review promise.

---

## What is left

Post-course work, in priority order — details and owners in [`STATUS.md`](STATUS.md)
and the GitHub issues:

1. **Resend domain verification** — the letter sender works, but Resend's test
   sender writes only to one inbox, so real decision letters wait on the club's DNS.
2. **Delete the demo accounts** (issue #7, phase 2) — a gate before a real reading
   period, since their passwords are in git history. Deleting, not rotating.
3. **A custom domain** — the current URL belongs to the class organization and will
   not outlive the course.
4. Reading weeks and per-reader workload counts (issue #6).

Known unflattering things are written down rather than hidden: see
[`agent-docs/gotchas.md`](agent-docs/gotchas.md). A dashboard setting has reported
"saved" while the project quietly kept the old value, and a SQL paste that fails
rolls back and looks like nothing happened — which is why every schema change in this
repo is proved by making it *refuse* something, never by trusting a "Success"
message.

---

## Where to read more

| File | What it is |
|---|---|
| [`STATUS.md`](STATUS.md) | The dated one-pager: live, verified, left |
| [`AGENTS.md`](AGENTS.md) | Current truth: state, commands, schema, first-hour gotchas |
| [`agent-docs/decisions.md`](agent-docs/decisions.md) | The 27 decisions with the alternatives that were rejected |
| [`agent-docs/history.md`](agent-docs/history.md) | What was built when, and what was proved |
| [`agent-docs/gotchas.md`](agent-docs/gotchas.md) | Every trap, grouped by where it bites |
| [`docs/handoff.md`](docs/handoff.md) | The page written for the club that inherits this |
