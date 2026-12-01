# Decisions — with the reasoning

Reference file for `AGENTS.md` §9, which carries the same list as one line each.
**The numbers are stable and are cited from code comments and other docs**
(`decisions.md` #16 is quoted in `app/src/lib/scrub.ts`, for example). Add new
decisions at the end; never renumber.

Most of these are "do not re-litigate" items. If a decision needs to change, change it
deliberately and record the new one — don't quietly edit the old text.

---

1. **Ruled out AI story generators.** Wanted "English as a whole" — reading, analysis,
   editing, publishing — not a text generator.
2. **Candidates:** lit-journal manager / close-reading room / scansion instrument.
   **Chose the lit-journal manager.**
3. **Scope: one club, not a platform.** Hardcode their workflow. This is what makes it
   finishable in one semester; a platform would need configurable stages, roles, and
   bylaws.
4. **Simplified the stack** to React + Vite + Supabase + Resend + a static host.
5. **Prisma dropped** (the service role bypasses RLS, which contradicts the security
   story). **Next.js dropped** (login-gated app, no SEO need).
6. **The security story IS the project:** RLS + a separate `authors` table, so a reader
   physically cannot fetch identity even by calling the database directly.
7. **Kennings is the real club** — Hanover College's literary journal. Real submission
   rules pulled from their Submissions page on Sep 23, 2026 live in `src/data/genres.ts`.
8. **The app lives in `app/`**, separate from `docs/` (the Jekyll site).
9. Supabase project created Sep 24; the anon key is the `sb_publishable_…` format.
10. **Auth = in-app self sign-up**, and the first member becomes Chief Editor via an RLS
    policy — no app-side promotion, because the app cannot be trusted with the rule it
    is enforcing.
11. **Insert-without-read-back:** a role with only an INSERT policy cannot read back the
    row it just inserted, so the public form generates the submission id with
    `crypto.randomUUID()` in the browser and inserts an explicit id instead of
    `.insert().select().single()`.
12. **One database for the app and the tests** — no second Supabase project. The
    blind-review tests then prove the *deployed* policies, a stronger claim than
    proving a replica's. The cost, which is real: the suites must stay read-only,
    because there is no DELETE policy to clean up after a write.
13. **Decisions are an act, not a label.** `Accepted`/`Hold`/`Rejected` carry
    `decided_at`, need a confirm, and are undone explicitly; the workflow dropdown only
    holds the three in-progress states. Enforced by check constraint, not just by the
    UI, because a dropdown that saves on change can be scrolled by accident.
14. **Readers do not see the outcome.** All three decision states read "With editors" to
    a reader — the author learns from a decision letter, not from a queue badge.
    Reversing it is one constant, but it is a workflow decision about Kennings.
15. **No secret key in the app.** Seeding demo users goes through the sign-up API and
    export goes through the Chief Editor's own session, both of which need only the
    publishable key — so the app's boundary is only ever the RLS boundary. If an Edge
    Function ever needs elevated writes, it gets one named, non-`VITE_` secret used via
    `@supabase/server`'s `withSupabase({ auth: 'secret' })`. This is also why publishing
    demo logins is not a leak: the bundle holds nothing but the publishable key.
16. **Metadata is stripped in the browser, at intake** (Nov 12), not in an Edge
    Function. The adversary is a careless author whose word processor filled in their
    name, not someone deliberately evading the app, so scrubbing what the form receives
    removes the realistic exposure. An Edge Function would be stricter and could not
    ship before the deadline. The residual hole — an author who skips the form and
    uploads straight to Storage with the publishable key — is written down rather than
    papered over (`gotchas.md` §4). The strictest option, dropping the anon upload
    policy and routing everything through a function, remains the right long-term move.
17. **The stored object name is generic on purpose** (`<uuid>/manuscript.<ext>`).
    `manuscript_path` is visible to readers, so the author's filename in that path
    leaked the identity blind review exists to withhold. Nothing may reintroduce it: no
    original filenames, no author name in the path, ever.
18. **Demo access is a build-time decision** (Nov 17). `VITE_DEMO_MODE` must be `"true"`
    or `"false"` for any production build or the build fails, and `false` removes the
    credentials from the bundle instead of hiding the box — a hidden box is still a
    published password to anyone who reads the JavaScript. `.env.production` says `true`
    for the graded demo. Phase 2 is deleting the accounts, because the passwords are in
    git history.
19. **Approval is the Chief Editor's, and a new account is pending by default** (Nov 17).
    The alternative — any editor approves — needs the `members` SELECT policy widened,
    which hands every editor the whole staff list, emails included. So a reader
    self-inserts with `active = false`, the policy *refuses* an insert claiming
    otherwise, and the bootstrap chief branch keeps `active = true` so a fresh project
    can still be born. The rule lives in the database; the app only explains it.
20. **A demo reset must reset *to* something, not just delete.** `demo-reset.sql` used to
    clear every sample rating, which left the queue with no "Scored" section and every
    editor page saying "no ratings yet" — a clean demo that looked broken. It now
    re-seeds one rating from the demo Reader, restores roles and genre staffs, and seeds
    one assignment. The visible state is part of the artifact.
21. **A staff team is a label, not a permission** (Nov 17). Staffs live in one
    `text[]` on `members` rather than a join table, because there are four of them, the
    list already exists in `genres.ts`, and the existing `members` policies (chief reads
    all, chief updates, a member reads their own row) are exactly the rules the feature
    needs — so the change added a column and zero policies. Teams deliberately do **not**
    filter the queue: hiding work from a reader is issue #6's assignment model, which
    needs its own decision about unassigned stories. The empty array means "general
    staff" so nothing had to be backfilled, and a check constraint keeps the column to
    real genre slugs.
22. **An assignment is one reader, one manuscript — and only the chief hands it out**
    (Nov 18). `assignments` stores a row per (submission, reader); "assign the whole
    Fiction staff" is a fan-out of those rows, not a second kind of record, so the queue
    and the database only ever reason about one shape. `unique (submission_id,
    reader_id)` makes the fan-out idempotent. No `week_of`: issue #6 proposed it, but no
    screen has a reading-week concept, and a column nothing reads is a column nobody
    keeps correct. The assignment **highlights** rather than filters — the reader queue
    shows *Assigned to you* above the whole blind queue — because strict assignment
    hides unassigned work from everyone, and the failure mode is a piece nobody reads.
    Chief-only, which retired the planned `list_readers()` function: the panel does not
    render for other editors, and the chief already reads `members`. The cost, stated
    plainly: only editors can see who owes a read, and a chief who is offline is a
    bottleneck. Reassignment is delete + insert — there is no UPDATE policy, so an
    assignment cannot be quietly rewritten in place.
23. **A real submission outranks a tidy demo** (Nov 19). The live project holds one
    submission that arrived through the public form — "Among Us" (Poetry, Nov 17) — and
    it is `Accepted`. The tidy move would be to reset it to `Received` or delete it so the
    demo matches `seed.sql`; that was rejected. Deleting it is destructive and looks
    exactly like deleting a real writer's manuscript, and the `Accepted` decision is the
    only end-to-end proof that the public form, the author row, and the status ladder all
    work on data nobody typed by hand. The rule that follows: **`demo-reset.sql` only
    touches seed UUIDs**, and no agent deletes a non-seed row on assumption. Demo tidiness
    is not worth one real manuscript.
24. **A letter is queued, not sent — and Hold says nothing** (Nov 20). Issue #8's
    shape, settled while building it. Four parts:
    *Deciding and notifying are separate acts.* Recording a decision writes a row to
    `email_outbox`; an editor pressing **Send** is what puts mail on the wire. Without
    that split, decision 13's undo would be a lie — you cannot unsend an email. So an
    undo withdraws an unsent letter (the one narrow DELETE policy in the schema:
    `is_editor() and sent_at is null`) and, if one already went, says so instead of
    pretending the undo was clean.
    *Hold sends nothing.* A writer hears a receipt, an acceptance, or a rejection, and
    nothing else. The reference for the letter's voice does not exist yet — writing "we
    are still considering it" raises a question the club cannot promise to answer on any
    clock — so the column simply refuses `'hold'`, and turning Hold on later is a
    migration plus a decision, not a UI change.
    *The row carries no identity.* No recipient and no name: the address is read from
    `authors` at send time. A leaked row leaks "this submission has a letter waiting",
    which is outcome data a reader still must not see — hence `is_editor()` on SELECT.
    *The receipt is a trigger, and the words never reach the browser.* Anon must never
    get INSERT on a mail queue, so a security-definer trigger on `authors` queues the
    receipt; a spammer who spams the form can only email themselves, because the letter
    always goes to that row's own address. And the letter text lives only in the Edge
    Function — previews come back from `dryRun` — so a reader opening devtools cannot
    read the rejection letter's wording.
    Cost, stated plainly: mail is manual (no cron), and the free-tier pause means a
    scheduler would be one more thing to notice going quiet. For a club that decides a
    hundred pieces a season, pressing Send is not the bottleneck.
25. **The public form is the anonymous door, and the page says so** (Nov 19). A writer
    testing the form while signed in got `new row violates row-level security policy` and
    nothing else. Nothing was wrong: `submissions`, `authors` and the `manuscripts` upload
    are granted `to anon` **only**, so a browser holding a login token is refused on the
    first call — Storage, which is why the message names no table. Two ways out were
    considered. Widening the three policies to `anon, authenticated` grants no new power
    (anyone could sign out and do exactly the same thing), but it makes "a writer" mean
    nothing in particular, and it lets a staff account put a piece in the queue where the
    author is already on the staff list. Rejected. Instead `/submit` reads `useAuth()` and
    renders *"You can't submit while signed in"* with one button that signs out and puts
    the form back on the **same URL**. Cost, stated plainly: a staff member who wants to
    submit has to sign out first — which is the honest answer, because a signed-in reader
    would otherwise be able to open their own piece in the queue they read. The refusal
    itself is proved, not argued: an insert that omits a `not null` column answers `23502`
    when RLS **passed** and `42501` when it refused, so both doors were tested against the
    live project without writing a row.

---

26. **A box is not a fence — the form checks what the database checks, and neither can
    prove an address is real** (Dec 1). Two questions arrived together: *is that a real
    email address*, and *can someone hack the site by typing anything into those boxes*.
    They have different answers, and saying so is most of the work.

    *Nothing was hackable, and nothing was checked.* The first half is why this was not
    an emergency: supabase-js sends the values as data, PostgREST never concatenates
    them into SQL, and RLS is the boundary behind it — typing `'; drop table
    submissions; --` into the email field is a string that fails a format test, not an
    attack. React prints text as text (`dangerouslySetInnerHTML` appears zero times in
    the tree, and the decision letters are plain text, `text:` not `html:`), so a
    `<script>` in the name field is a silly name. The second half is the real gap: the
    page had no check at all beyond the browser's `type="email"`, and no `required`,
    and no length cap — so `asdf@asdf.com` failed nothing, and a script could post a
    megabyte into `members.name`.

    *One rule, two places.* `lib/loginForm.ts` holds the Zod schemas the page and the
    reset form both use — trimmed email, name 1–100, password 8–72 — and
    `20261201000000_member_text_limits.sql` puts the same two caps on `members` as a
    CHECK. The form is the courtesy; the database is the rule, which is where this
    project has put every other rule. Sign-in deliberately checks **only** that a
    password was typed: accounts made under the old six-character policy still exist,
    and a rule that locks a member out of their own account is not a security
    improvement.

    *Eighty characters or seventy-two.* bcrypt hashes the first 72 bytes and drops the
    rest, so a longer password *looks* accepted and then behaves like its first 72
    characters. Refusing it is kinder than truncating it.

    *"Real" is one thing a form cannot check.* Only a confirmation link can — and it is
    still off, deliberately. The built-in mailer is rate-limited and does not reliably
    reach a stranger's inbox, while an unconfirmed account has no Chief override: turn
    it on early and a real new reader is simply locked out. So the toggle is flipped in
    the session that deploys `send-letters` and sets `RESEND_API_KEY` (issue #8), when
    the link actually arrives. Until then a made-up address buys an inactive reader who
    can read nothing (decision 19) — clutter in the Staff tab, not access to anything.

    *Stated plainly:* none of this stops a script from creating thirty junk accounts in
    five minutes. The answer to that is the join-with-a-code item in the plan (or a
    Turnstile captcha), which is a different decision — and the pending-reader gate
    already makes such an account harmless, which is why it can wait. Proven rather than
    argued: `e2e/login-validation.spec.ts` types a made-up address and a weak password,
    asserts both messages, and asserts **zero** requests reached `/auth/v1/` — so the
    spec that guards the rule also proves it writes nothing.

    *Live as of Dec 1:* `password_min_length = 8` and the three required character classes,
    set by one Management API `PATCH`. That call is where the API and `config.toml`
    disagree — different key names, and a `200` that changes nothing when they are wrong.
    Proved by a read-back and a `422 weak_password` probe; recipe in `gotchas.md` §2.

---

27. **You cannot change your own role, and the reason is lockout** (Dec 1). The Staff tab
    already greys out the dropdown and the Deactivate button on the row marked *(you)* —
    `disabled={isSelf}` — which looks like the rule and is only the courtesy. The policy
    behind it asks "are you a chief editor?", never *which* member you are editing, so one
    `PATCH /rest/v1/members?id=eq.<own row>` with `{"role":"reader"}` walked around it.

    *The danger is not a demotion, it is a brick.* With zero **active** chief editors
    nobody can approve a reader, hand out an assignment, or send a letter — and the
    bootstrap branch of the join policy only promotes someone while `members` is **empty**.
    Once the table has rows, a single self-demotion cannot be undone from the app at all;
    it takes SQL. That is why this is a database rule and not a `disabled` attribute.

    *A trigger, not a tighter policy.* `with check (user_id <> auth.uid())` on "chief
    updates members" is one line and would also forbid a chief editing their **own**
    genre-staff chips — a label, not a permission (decision 21) — which the Staff tab
    offers today. A `before update` trigger refuses only a changed `role` or `active` on
    your own row, and it can say why: *"You cannot change your own role or deactivate
    yourself. Another Chief Editor has to do it."* A raw RLS refusal would read as a bug in
    the page. `new.user_id = auth.uid()` is NULL with no signed-in user, so the guard is a
    no-op for the SQL editor and the service role: an emergency repair still works.

    *The cost, stated plainly:* a club with a **single** chief cannot hand the job over
    inside the app. The path is promote a second chief (allowed), then let them demote you.
    The gentler rule — "cannot demote the **last** active chief" — was rejected as more
    logic for less: it still lets a chief deactivate themselves in a two-chief club and
    strand the other one as the only approver.

    *Proved without a demotion.* The probe asks to set a chief's own role to `reader` **and**
    a staffs value that violates `members_staffs_known` in the same statement, so whichever
    fence fires, the row is untouched — and the message says which one fired. The paste
    also ends with a catalog read of `pg_trigger`. The Staff tab's half is asserted in
    `e2e/authenticated.spec.ts`: the *(you)* row has no dropdown, no Deactivate button, and
    the sentence explaining why.

---

## Appendix — glossary (full)

`AGENTS.md` §11 keeps the short list an agent needs constantly. The rest:

- **Anon / publishable key** — the public "door key" baked into the frontend; grants
  nothing by itself. Now `sb_publishable_…`.
- **Login token** — the "ID card" a staff member gets at login; carries their role;
  checked by RLS on every request.
- **RLS** — database rules deciding what each role can read; makes blind review
  structural.
- **Blind review** — readers see title/genre/manuscript only, never author.
- **Insert-without-read-back** — an INSERT-only role can't use `.insert().select()`;
  generate the UUID client-side instead.
- **Signed URL** — a temporary, time-limited link to a private Storage file (the editor
  detail page uses one).
- **Bootstrap chief editor** — the RLS policy that lets the FIRST sign-up become Chief
  Editor (`member_count() = 0`).
- **Edge Function** — Supabase's serverless function; the only server code.
- **Recusal** — a reader who knows the author locks their vote; the average is computed
  over voters only.
- **Genre → rules → form flow** — writer picks a genre, sees that genre's rules, then
  lands on the form (genre is no longer a form field).
- **Marp** — markdown → slides; deck lives in `docs/slides/`.
- **Roles** — Managing Editor / Reader / Submitter (external, no accounts). The Member
  manager uses the finer 6-role ladder: Reader → Staff Editor → Editor → Co-Editor →
  Chief Editor → Advisor.
- **Pending reader** — a member row with `active = false`: the account exists, the person
  can sign in, and they can read nothing. Activating it in the Staff tab is the approval
  step (issue #5). Same flag as deactivation, which is why the database — not the UI — is
  what ultimately decides.
- **Genre staff** — a team label on a person (`members.staffs`: Fiction, Poetry,
  Creative Nonfiction, Visual Arts, or none). It says who usually reads what; it changes
  nothing a reader is allowed to open.
- **Assignment** — one row saying "this reader is expected to read this manuscript"
  (`assignments`). Only the Chief Editor hands them out, and assigning a whole staff is
  one click that writes several rows.
- **Assigned to you** — the highlighted box at the top of the reader queue. A highlight,
  not a fence: everything else is still below it, because an unassigned piece must not be
  a piece nobody reads.
