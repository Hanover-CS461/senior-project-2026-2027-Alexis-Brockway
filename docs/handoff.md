---
layout: default
title: Keeping it running
---

# Keeping it running

One page for whoever looks after this after the course ends. The developer
details live in `app/README.md`; this is the operational half.

## What this is, and where it lives

A submission manager for **Kennings**, Hanover College's literary journal. It
replaces a paid platform (Submittable) for one club's reading period: writers
submit, readers score blind, editors decide.

- **The app:** [the live site](app/) — bookmark this, not the repository
- **The code:** the GitHub repository it is served from
- **The data:** a Supabase project (free tier), which the app talks to directly

Opening the app needs no account. The sign-in page used to print two throwaway logins — a
**Chief Editor** and a **Reader** — for looking around; **those are no longer shown** (since
Dec 7, 2026), because the journal is moving toward real manuscripts. Create an account
instead: a new one starts inactive and reads nothing until a Chief Editor approves it.

Here is what the club's readers see — a phone-sized screenshot of the live app,
signed in as the demo Reader:

<img src="assets/reader-queue.png" width="320" alt="The reader queue on a phone: titles, genres and statuses, with no author names">

Titles, genres, dates, statuses. No author name, no email, no bio — and not
because the page hides them. The database has no rule that lets a reader read the
`authors` table at all.

## Everything in it is fictional — with one exception

Every seeded submission, author name, bio and manuscript was created as sample
data in October 2026, so it is safe to click, score, accept, reject and break.

**The exception is "Among Us" (Poetry), submitted on Nov 17, 2026 through the
public form, and currently `Accepted`.** It came from the open form, so treat it
as a real writer's manuscript: do not delete it, do not reset it with
`demo-reset.sql` (that script deliberately leaves it alone), and do not pretend
its decision is a sample.

## What you inherit

| Piece | Where | Note |
|---|---|---|
| Code and site | the GitHub repository | Public. Editing it rebuilds the site automatically. |
| Database, logins, file storage | the Supabase project | Free tier; one project; the app has only the public key |
| The domain | *not yet the club's* | The address is owned by the class organization and will not outlive the course |

The domain is the one piece of this that is genuinely temporary. Pointing
`app.kenningsliteraryjournal.com` at the site is a DNS record on a domain Kennings
already owns, and it is the first thing worth doing after the course: every link
you have handed out survives the move only if the domain comes before anything
else.

## The one ritual

The free database tier **pauses after about a week of inactivity**, and a paused
project looks like a broken app even though the page still loads. A scheduled
GitHub Action pings it every three days to prevent that.

- **A green run means everything is fine.** You do not need to do anything.
- **A red run means the project is paused.** Open the Supabase dashboard,
  choose the project, and press restore. The data comes back intact.
- GitHub turns scheduled jobs off after **60 days with no commits** to the
  repository. Any commit restarts it — a typo fix in this page will do.

## If the demo looks wrong

While the two logins were printed on the sign-in page, a visitor could change a decision,
wipe a score, or demote them; the passwords were also in the code's history. That page no
longer shows them (Dec 7, 2026), but the accounts still exist, so the undo still applies.
Nothing is lost — the seeded pieces are sample data (one real submission, "Among Us", is
deliberately left alone) — but the app can start looking odd. Paste
`app/supabase/demo-reset.sql` into the Supabase SQL editor and it goes back to how it looked
on day one.

## What is not built yet

- **Decision letters.** The six statuses work and are enforced by the database.
  Recording a decision now queues a letter for the writer, and the Letters tab lists
  the queue and sends it through Resend. The sending function is **deployed** and the
  mail key is set (Dec 7); what still holds letters back is the sender: until the
  journal's own domain is verified with Resend, mail can only go to the person who owns
  the Resend account. Sending is a separate button on purpose, so an undo can still
  withdraw a letter that has not gone out. **Hold sends nothing.** The letter texts are
  also still templates that should be rewritten in the journal's own voice.
- **Invite codes.** Sign-up is open: anyone who finds the page can create an
  account. An account now starts **inactive**, so it can read nothing until the
  Chief Editor activates it from the Staff tab — that is the approval step, and
  it lives in the database, not the page. Invite codes would replace "sign up,
  then wait" with "join with a code", which is friendlier but not safer.
- **Real email delivery.** Password reset links point at the right place, and on
  Nov 19 a reset mail actually reached a real inbox and its link worked. But they
  ride Supabase's built-in demo mailer, which is rate-limited and often lands in
  spam — fine for a demo, not for a reading period. Production mail belongs on
  Resend.
- **Reader names next to notes.** Notes reach editors unattributed, because only
  the Chief Editor may read the staff table.

## If something is genuinely wrong

The security model is worth understanding before changing anything: readers are
kept blind by **database rules** (row-level security), not by the interface. A
separate `authors` table holds identity, and no reader has permission to read it
— so a reader cannot see who wrote what even by calling the database directly.
Anything that moves author identity into the submissions table, or gives readers
a policy on `authors`, breaks the whole point of the project.

