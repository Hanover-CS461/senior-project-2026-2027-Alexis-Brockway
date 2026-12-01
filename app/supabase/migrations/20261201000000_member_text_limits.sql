-- ============================================================
-- Migration 20261201000000_member_text_limits
-- A name is a name: caps on the two text fields a member writes.
--
-- The sign-in form now checks the same limits in
-- `app/src/lib/loginForm.ts`, but the form is a courtesy, not a
-- fence. Anyone signed in can call PostgREST directly and insert
-- their own `members` row (that INSERT policy is the whole point
-- of self-sign-up), and nothing today stops that request carrying
-- a megabyte of text in `name`.
--
-- This does not plug a leak. React prints a name as text and never
-- runs it, no SQL here is string-concatenated, and readers cannot
-- read `authors` at all — so the payload was never executable. What
-- it buys is that the one column a Chief Editor reads in the Staff
-- tab, and the address used for password recovery, stay the shape
-- they are supposed to be. The database is where this project puts
-- its rules, so it belongs here rather than only in a form.
--
-- Limits, and why those numbers:
--   name   100  what the form accepts; long enough for every real name
--   email  254  the longest address the mail standards allow
--
-- Nothing existing violates these (the live rows are the demo
-- accounts, the two test accounts, and real staff), so this is a
-- plain ADD, not a NOT VALID / VALIDATE pair.
-- ============================================================

alter table public.members
  drop constraint if exists members_name_length;

alter table public.members
  add constraint members_name_length
  check (char_length(name) <= 100);

alter table public.members
  drop constraint if exists members_email_length;

alter table public.members
  add constraint members_email_length
  check (char_length(email) <= 254);

-- ------------------------------------------------------------
-- Proof, in the same paste. A constraint that exists but is not
-- enforced is worse than none, so this asks the catalog directly
-- rather than trusting the editor's "Success. No rows returned".
-- Expect: two rows, both `true`, and the expression shown.
-- ------------------------------------------------------------
select
  conname,
  convalidated,
  pg_get_constraintdef(oid) as definition
from pg_constraint
where conrelid = 'public.members'::regclass
  and conname in ('members_name_length', 'members_email_length')
order by conname;

-- And a live refusal, which is the only real proof. This borrows an
-- existing `user_id` so the foreign key cannot muddy the result, and
-- `on conflict do nothing` means no row is written whichever way it
-- goes — if the length check fires, the insert stops before that.
--
-- Expect one notice: "refused a 101-character name — good".
-- "did NOT refuse" means the paste above did not land: re-read the
-- first error rather than pasting the whole thing again.
do $$
declare
  v_user uuid;
begin
  select user_id into v_user from public.members limit 1;

  if v_user is null then
    raise notice 'No members rows to borrow; refusal test skipped.';
    return;
  end if;

  begin
    insert into public.members (user_id, email, name, role)
    values (v_user, 'too-long@example.com', repeat('a', 101), 'reader')
    on conflict (user_id) do nothing;

    raise notice 'members_name_length did NOT refuse a 101-character name';
  exception
    when check_violation then
      raise notice 'members_name_length refused a 101-character name — good';
  end;
end
$$;
