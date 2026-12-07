# Kennings Submission Manager

A club-scoped submission manager for **Kennings**, Hanover College's literary
journal. It replaces the paid Submittable workflow — intake, blind review, reader
notes, and decisions — at essentially zero cost.

**Live app:** https://hanover-cs461.github.io/senior-project-2026-2027-Alexis-Brockway/app/
**Project site:** https://hanover-cs461.github.io/senior-project-2026-2027-Alexis-Brockway/
**Handoff notes:** [`../AGENTS.md`](../AGENTS.md) — read this first.

## The idea

Blind review is enforced by the **database**, not the interface. Author identity
lives in its own table (`authors`), and readers have no RLS policy on it at all.
A reader cannot fetch who wrote a submission even by calling the API directly with
their own token — the database refuses. Nothing in the UI is hiding it.

| Role | Can read submissions | Can read authors | Can manage staff |
|---|---|---|---|
| Anonymous writer | insert only | insert only | no |
| Reader | yes (active) | **no policy — impossible** | no |
| Editor and up | yes | yes | no |
| Chief Editor | yes | yes | yes |

## Running it locally

```bash
cd app
npm install
npm run dev -- --host 0.0.0.0    # --host so a Windows browser can reach WSL
```

Open http://localhost:5173/.

Supabase credentials come from `app/.env` (gitignored). A fresh clone can copy
`app/.env.production`, which holds the project URL and the **publishable** key —
both public by design, since Vite inlines them into the bundle anyway. RLS is what
protects the data. Never put a `service_role` / `sb_secret_…` key in this app.

## Commands

| Command | What it does |
|---|---|
| `npm run dev` | Vite dev server |
| `npm run build` | `tsc -b && vite build` |
| `npm run lint` | oxlint (warnings only; must stay exit-0) |
| `npm test` | Vitest: unit + live anon-RLS + authenticated RLS (env-gated) |
| `npm run test:e2e` | Playwright browser specs |
| `npm run db:push` | Apply migrations to the live project (needs `db:link`) |
| `npm run db:new -- <name>` | Create a new timestamped migration |

Database changes are **code**: the schema lives in `app/supabase/migrations/` and
is applied in order. Never edit a migration that has already been applied — add a
new one.

## Testing

`npm test` covers role helpers, the membership join logic, and the live RLS
boundary. `npm run test:e2e` drives the real UI in Chromium.

Seven tests are **skipped unless `app/.env.test` exists** (see `.env.test.example`):

- `src/lib/rls-auth.test.ts` — a signed-in reader is blind to `authors` and sees
  only their own membership row; the Chief Editor is unblinded.
- `e2e/authenticated.spec.ts` — a reader lands in the queue and is still stopped at
  `/editor`, the Chief Editor walks through and can export the CSV, and a signed-in
  reader never sees an author's name.

Those credentials are deliberately **not committed**, so CI runs the anonymous
half only. Locally, filling in `.env.test` activates the rest.

Last full run: **Dec 1, 2026** — `./scripts/acceptance.sh` **8/8 green**: `npm test`
**130 passed**, `npm run test:e2e` **21 passed** (the authenticated spec needs
`.env.test`), three live URLs 200, both auth probes on the Pages app, keep-alive green.
The same command is what the README's "whole check" line used to describe; it now reads
the suites' real counts instead of a hardcoded target.

## Demo access

Sample data is seeded (`app/supabase/seed.sql`), so the queue and reader flow have
something to show. Every seeded submission, author and manuscript is fictional —
with one exception: **"Among Us" (Poetry), submitted Nov 17, 2026 through the public
form, is a real submission with a real author row and currently reads `Accepted`.** Do
not delete it, and note that `demo-reset.sql` deliberately leaves it alone.

These two accounts are **no longer listed on the sign-in page** — since Dec 7, 2026 the
production build sets `VITE_DEMO_MODE=false`, so `DemoAccessBox` and both addresses are
absent from the bundle (the dev server still shows the box). A visitor now has to create an
account, and a new account stays inactive until a Chief Editor approves it. They are still
the accounts the authenticated tests sign in as, so they must keep their roles and they must
not be deleted until replacement test accounts exist.

| Account | Email | Password |
|---|---|---|
| Chief Editor | `kennings.chief@example.com` | `KenningsTest2026!` |
| Reader | `kennings.reader@example.com` | `KenningsTest2026!` |

Because those logins are public, so is the power to change a decision, wipe a
score, or demote a role. The seeded data is fictional, so that costs nothing — but
it does make the demo drift, and demoting the demo Chief Editor breaks the local
browser tests. `app/supabase/demo-reset.sql` is the undo: paste it into the
Supabase SQL editor and the six sample statuses, the ratings, and both demo roles
go back to their seeded values.

## Blind review, down to the file

The database hides who wrote a submission. A file is a second way to find out, so
intake closes that too:

- **The stored name is generic.** Uploads land at `<uuid>/manuscript.<ext>`, never the
  author's filename — `manuscript_path` is readable by readers, so
  `Alexis_Brockway_draft3.docx` would have given the game away.
- **Metadata is stripped in the browser before the upload.** Images are re-encoded
  through a canvas (which drops EXIF, IPTC, XMP and PNG text chunks), `.docx` has its
  creator / last-modified-by / title / company fields blanked, and PDFs get their info
  dictionary cleared.
- **What is not covered:** the legacy `.doc` format cannot be scrubbed — the form warns
  as soon as one is chosen — and `pdf-lib` does not reach PDF XMP packets. Someone who
  skips the form entirely can still upload straight to Storage with the publishable key;
  that boundary is RLS, not the form. See issue #3 in `../AGENTS.md` for the plan.

## Export

The editor dashboard's **Export** tab writes what the club owns to CSV: submissions
joined with author and average score, reader scores and notes, and (Chief Editor
only) the staff list. Nothing is stored on a server — the queries run through the
signed-in session, so the export can only ever contain what RLS already lets that
person read. Cells that begin with `=`, `+`, `-` or `@` are prefixed with an
apostrophe, so a submission titled like a spreadsheet formula cannot execute when
the file is opened.


## Stack

React 19 + Vite + TypeScript, Supabase (Postgres, Auth, Storage, RLS), hosted on
GitHub Pages under the existing Jekyll site. One deploy pipeline, no servers to
maintain after graduation.

## Known gaps

- The legacy `.doc` format cannot be scrubbed of author metadata, and PDF XMP packets
  survive `pdf-lib` — both are named in "Blind review, down to the file" above.
- Reader notes are shown to editors without attribution, because only the Chief
  Editor may read the `members` table. The export follows the same rule: the
  scores file carries the notes but no reader column.
- **Decision letters are queued, and the sender is deployed — but no key is set.**
  `email_outbox` (migration `20261120000000`) records a receipt on submit and a letter when
  an editor records Accepted or Rejected; Hold sends nothing, and `kind` refuses `'hold'`.
  The `send-letters` Edge Function drains the queue through Resend; it was **deployed
  Dec 7, 2026** (`--project-ref … --use-api`, no `db:link` needed) and proved with a
  `dryRun` that renders the queue without writing. A real send answers `503 "Mail is not
  configured yet"` until `RESEND_API_KEY` + `FROM_EMAIL` are set as function secrets. Even
  then, Resend needs the club's DNS before it can write to real writers (see
  `app/supabase/functions/send-letters/README.md`).
- Auth email rides Supabase's built-in demo mailer, which is rate-limited to a
  handful per hour and often lands in spam. **Delivery was proven on Nov 19, 2026:** a
  password-reset mail reached a real Gmail inbox and its link opened the change-password
  form on the deployed app. What is still unproven is *volume* — a shared sender is not
  a mail service for a reading period, so production auth mail belongs on Resend, like
  the decision letters will.
- Sign-up is open. Anyone who finds the sign-in page can create an account, and
  they join as a Reader; there are no invite codes yet. The boundary that still holds
  is the one that matters: a Reader cannot read the `authors` table, so a stranger
  with an account sees manuscripts, never names.
- **The probe objects are gone; orphan test uploads are not.** `manuscripts/probe.txt`
  and `manuscripts/samples/probe-test.txt` were deleted Nov 19 and verified with the
  chief's bucket listing. What is left is inert clutter: `curl-test/`,
  `node-test-1790263302941/`, and seven UUID folders of test uploads no submission
  references. The app cannot delete them (no delete policy, even for the chief), so
  removing them needs the dashboard or a service-role call — after the deadline.
- The free tier pauses the database after about a week of inactivity, and a paused
  project is a broken queue even though the page still loads.
  `.github/workflows/keep-alive.yml` pings it every three days for exactly that reason:
  a **red run means the project is paused**, and it needs reactivating from the
  Supabase dashboard. GitHub also disables scheduled workflows after 60 days of repo
  inactivity, so any commit restarts the cron.
