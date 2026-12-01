import type { MemberRole } from '../data/members'
import { MAX_EMAIL_LENGTH, MAX_NAME_LENGTH } from './loginForm'

export interface MemberRow {
  user_id: string
  role: MemberRole
  name: string
  /**
   * `false` means the account exists but has not been approved yet, and
   * `is_active_member()` therefore hides submissions and manuscripts from it.
   * A new reader self-inserts inactive (issue #5); the Chief Editor activates
   * them from the Staff tab.
   *
   * Optional only so a caller that does not care about the flag (a role check)
   * can build a row without it. Anything that decides whether to show the work
   * must treat `undefined` as "not approved" — see `isPendingApproval()`.
   */
  active?: boolean
  /**
   * Genre staffs, from `members.staffs` (`20261118000000`). `[]` or missing
   * means general staff. Labels only — this never gates what a reader may read,
   * so an older query that omits the column is harmless.
   */
  staffs?: string[]
}

export interface JoinUser {
  id: string
  email?: string | null
  name?: string | null
}

export interface MembershipClient {
  findMember(userId: string): Promise<MemberRow | null>
  insertMember(row: {
    user_id: string
    name: string
    email: string
    role: MemberRole
    active: boolean
  }): Promise<MemberRow | null>
}

export async function joinClub(
  user: JoinUser,
  client: MembershipClient,
): Promise<MemberRow | null> {
  const existing = await client.findMember(user.id)
  if (existing) return existing

  // The caps match `20261201000000_member_text_limits.sql`. They are applied
  // here as well as in the form because this row is built from
  // `user_metadata.name`, which a hand-rolled sign-up can set to anything — a
  // CHECK constraint would then refuse the insert and leave the account with no
  // member row at all. Trimming a stranger's name is the kinder failure.
  const name = (user.name?.trim() || user.email?.trim() || '').slice(
    0,
    MAX_NAME_LENGTH,
  )
  const base = {
    user_id: user.id,
    name,
    email: (user.email ?? '').trim().slice(0, MAX_EMAIL_LENGTH),
  }

  // `active` is sent explicitly rather than left to the column default, so the
  // approval rule is visible here and testable without a database. The policy in
  // 20261117000000_reader_approval.sql is what enforces it: a reader insert that
  // claims `active: true` is refused, and the chief branch is only allowed while
  // the project is empty (or it could never be bootstrapped).
  const chief = await client.insertMember({
    ...base,
    role: 'chief_editor',
    active: true,
  })
  if (chief) return chief

  return client.insertMember({ ...base, role: 'reader', active: false })
}
