-- ============================================================
-- Migration 20261201010000_member_self_change_guard
-- You cannot change your own role, and you cannot deactivate yourself.
--
-- The Staff tab already greys out the dropdown and the Deactivate
-- button on the row marked "(you)" — `disabled={isSelf}` in
-- MemberManager.tsx. That is a courtesy, not a rule: the row is one
-- REST call away from anyone holding a login
-- (`PATCH /rest/v1/members?id=eq.<own row>` with `{"role":"reader"}`),
-- and the policy behind it only asks "are you a chief editor?" — it
-- never asks *which* member you are editing.
--
-- Why this matters more than it looks: with zero ACTIVE chief
-- editors the club is bricked. Nobody can approve a reader, hand out
-- an assignment, or send a letter, and the bootstrap branch of the
-- join policy only promotes someone while `members` is EMPTY. So a
-- single self-demotion cannot be undone from the app at all; it takes
-- SQL. (The emergency SQL is in `agent-docs/gotchas.md` §2.)
--
-- Why a trigger and not a tightened policy:
--
--   * The blunt version — `with check (user_id <> auth.uid())` on
--     "chief updates members" — would also forbid a chief from
--     editing their OWN genre-staff chips, which the Staff tab offers
--     today and which is a label, not a permission (decision 21).
--   * A trigger can say why. Postgres would otherwise answer "new row
--     violates row-level security policy", which reads as a bug in
--     the page; this raises a sentence the interface can display.
--   * `new.user_id = auth.uid()` is NULL when no user is signed in,
--     so the guard is a no-op for the SQL editor and for the
--     service role. An emergency repair still works.
--
-- A same-value update (`role` set to the role you already have) is
-- allowed, because `is distinct from` is false and nothing changed.
-- ============================================================

create or replace function public.members_guard_self_change()
returns trigger
language plpgsql
as $$
begin
  if new.user_id = auth.uid()
     and (
       new.role is distinct from old.role
       or new.active is distinct from old.active
     )
  then
    raise exception using
      errcode = '42501',
      message = 'You cannot change your own role or deactivate yourself. Another Chief Editor has to do it.';
  end if;

  return new;
end;
$$;

drop trigger if exists members_guard_self_change on public.members;

create trigger members_guard_self_change
  before update on public.members
  for each row execute function public.members_guard_self_change();

-- ------------------------------------------------------------
-- Proof 1 — the trigger exists on the table. Expect one row named
-- members_guard_self_change, with BEFORE UPDATE in its definition.
-- ------------------------------------------------------------
select
  t.tgname,
  pg_get_triggerdef(t.oid) as definition
from pg_trigger t
where t.tgrelid = 'public.members'::regclass
  and not t.tgisinternal
order by t.tgname;

-- ------------------------------------------------------------
-- Proof 2 — it refuses, and the row is left untouched.
--
-- The SQL editor runs as `postgres`, where auth.uid() is null, so
-- the claim is simulated for the length of this block and then put
-- back. The UPDATE lives in its own block: if the guard fires, the
-- exception rolls it back; if the guard somehow does NOT fire, the
-- `raise exception` below it does the same job. Either way the chief
-- ends this paste exactly as they started it.
--
-- Expect: "refused — You cannot change your own role or deactivate
-- yourself. Another Chief Editor has to do it."
-- "GUARD MISSING" means the paste above did not land: re-read the
-- first error rather than pasting the whole thing again.
-- ------------------------------------------------------------
do $$
declare
  v_chief uuid;
begin
  select user_id into v_chief
  from public.members
  where role = 'chief_editor' and active
  order by created_at
  limit 1;

  if v_chief is null then
    raise notice 'No active chief editor found; refusal test skipped.';
    return;
  end if;

  perform set_config(
    'request.jwt.claims',
    json_build_object('sub', v_chief, 'role', 'authenticated')::text,
    true
  );

  begin
    update public.members set role = 'reader' where user_id = v_chief;

    -- Reaching this line means the guard did not fire. Undo, loudly.
    raise exception 'guard missing: a chief editor demoted themselves';
  exception
    when sqlstate '42501' then
      raise notice 'refused — %', sqlerrm;
    when sqlstate 'P0001' then
      raise notice 'GUARD MISSING — the update was allowed; nothing was kept, but the trigger is not working.';
  end;

  perform set_config('request.jwt.claims', '', true);
end
$$;
