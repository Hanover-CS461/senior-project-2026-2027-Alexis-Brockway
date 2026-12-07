import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { useAuth } from '../lib/auth'
import { canManageMembers } from '../lib/roles'
import {
  groupByStaff,
  hasStaff,
  staffNamesFromCsv,
  staffNamesFor,
  toggleStaff,
} from '../lib/staffs'
import {
  MEMBER_ROLES,
  MEMBER_STAFFS,
  roleLabel,
  type Member,
  type MemberAuditEntry,
  type MemberRole,
} from '../data/members'

/**
 * Turns one `member_audit` row into a sentence. The table stores raw values
 * (`old_value`/`new_value` as text), so the human wording lives here rather
 * than in the database — a role slug like `co_editor` should never reach a
 * reader's eyes, and `roleLabel()` is the same mapping the dropdown uses.
 *
 * `nameOf` is passed in because the audit row only knows user ids; the parent
 * already has the members list in memory and is the cheapest place to resolve
 * one back to a name.
 */
function describeAudit(
  entry: MemberAuditEntry,
  nameOf: (id: string | null) => string,
) {
  const actor = nameOf(entry.actor_id)
  const target = nameOf(entry.target_user_id)
  if (entry.action === 'role_change') {
    return `${actor} changed ${target} to ${roleLabel(entry.new_value ?? '')}`
  }
  if (entry.action === 'deactivate') return `${actor} deactivated ${target}`
  if (entry.action === 'reactivate') return `${actor} reactivated ${target}`
  if (entry.action === 'staff_change') {
    // `new_value` is a CSV of genre slugs (or empty). staffNamesFromCsv turns
    // it back into "Fiction, Poetry" and returns '' when the list is empty,
    // which is the difference between "put on" and "took off every staff".
    const staffs = staffNamesFromCsv(entry.new_value)
    return staffs
      ? `${actor} put ${target} on ${staffs}`
      : `${actor} took ${target} off every staff`
  }
  return `${actor} updated ${target}`
}

/**
 * The Staff tab: roles, active flags, genre staffs, and the recent-activity log.
 *
 * Three ideas hold this component together:
 *
 *   1. Approval lives here. Every new sign-up arrives with `active = false`
 *      (the database default) and sees nothing until a Chief Editor presses
 *      Activate on their row. That button is the reader-approval gate.
 *   2. Your own row is read-only. The database refuses a self-demotion via the
 *      `members_guard_self_change` trigger, so this is only an explanation — a
 *      greyed-out dropdown would read as a broken page, and hiding the controls
 *      outright would look like a permission bug.
 *   3. Writes are optimistic. The row updates before the request returns, then
 *      reverts if Postgres says no. On a slow phone the alternative is a table
 *      that looks frozen for a second after every click.
 *
 * Only `canManageMembers()` may open this at all — anyone else gets the one-line
 * refusal below. The real gate is still RLS: this check only decides what to
 * render.
 */
function MemberManager() {
  const { member: currentMember } = useAuth()
  const isChief = canManageMembers(currentMember?.role)

  const [members, setMembers] = useState<Member[]>([])
  const [audit, setAudit] = useState<MemberAuditEntry[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [savingId, setSavingId] = useState<string | null>(null)

  /**
   * One fetch for the table and one for the activity log. `staffs` is a
   * Postgres text[] that can come back as null on an older row, so it is
   * normalised to [] here — the rest of the component assumes an array and
   * would crash on `.length` otherwise.
   */
  const load = useCallback(async () => {
    setLoading(true)
    setError(null)

    const { data, error } = await supabase
      .from('members')
      .select('id, user_id, name, email, role, staffs, active')
      .order('created_at', { ascending: true })

    if (error) {
      setError(error.message)
      setMembers([])
      setLoading(false)
      return
    }
    setMembers((data ?? []).map((m) => ({ ...m, staffs: m.staffs ?? [] })))

    const { data: log } = await supabase
      .from('member_audit')
      .select(
        'id, actor_id, target_user_id, action, old_value, new_value, created_at',
      )
      .order('created_at', { ascending: false })
      .limit(20)
    setAudit(log ?? [])

    setLoading(false)
  }, [])

  useEffect(() => {
    load()
  }, [load])

  /**
   * Resolve an audit row's user id to a display name. Falls back to the signed-in
   * user's own name (their row may not be in the list yet), then to "someone" so
   * a deleted account still produces a readable sentence instead of "undefined".
   */
  const nameOf = (userId: string | null) =>
    members.find((m) => m.user_id === userId)?.name ??
    (userId && userId === currentMember?.user_id
      ? currentMember?.name
      : null) ??
    'someone'

  /**
   * The write pattern shared by all three editors below (role, active, staffs):
   * remember the previous list, show the change immediately, and put the old
   * list back if the request fails. That is safer than re-fetching first — a
   * failed write would otherwise leave the UI showing a change the database
   * never made, and a successful one triggers `load()` anyway.
   */
  const changeRole = async (target: Member, role: MemberRole) => {
    setSavingId(target.id)
    const previous = members
    setMembers(members.map((m) => (m.id === target.id ? { ...m, role } : m)))
    const { error } = await supabase
      .from('members')
      .update({ role })
      .eq('id', target.id)
    setSavingId(null)
    if (error) {
      setMembers(previous)
      setError(error.message)
      return
    }
    load()
  }

  /**
   * Activate / deactivate. Deactivating is a soft delete: the row (and its
   * history) stays, but `is_active_member()` starts returning false, so access
   * drops on the member's very next request — no need to wait for their token
   * to expire. Activating is the reader-approval step.
   */
  const toggleActive = async (target: Member) => {
    setSavingId(target.id)
    const previous = members
    setMembers(
      members.map((m) =>
        m.id === target.id ? { ...m, active: !m.active } : m,
      ),
    )
    const { error } = await supabase
      .from('members')
      .update({ active: !target.active })
      .eq('id', target.id)
    setSavingId(null)
    if (error) {
      setMembers(previous)
      setError(error.message)
      return
    }
    load()
  }

  const changeStaff = async (target: Member, slug: string) => {
    const next = toggleStaff(target.staffs, slug)
    setSavingId(target.id)
    const previous = members
    setMembers(
      members.map((m) => (m.id === target.id ? { ...m, staffs: next } : m)),
    )
    const { error } = await supabase
      .from('members')
      .update({ staffs: next })
      .eq('id', target.id)
    setSavingId(null)
    if (error) {
      setMembers(previous)
      setError(error.message)
      return
    }
    // Re-read rather than trusting the optimistic copy: this also refreshes the
    // audit trail, so the `staff_change` line appears immediately.
    load()
  }

  if (!isChief) {
    return (
      <div className="members">
        <h2>Staff</h2>
        <p className="empty">Only the Chief Editor can manage staff.</p>
      </div>
    )
  }

  // The "who's on each staff" summary at the bottom, built from the same list
  // rather than a second query.
  const staffGroups = groupByStaff(members)

  return (
    <div className="members">
      <h2>Staff</h2>
      <p className="hint">
        Change roles or deactivate members. Deactivating is a soft delete —
        their history is kept, but they lose access immediately. New sign-ups
        arrive <strong>inactive</strong>: activating one is how you approve a
        reader, and until you do they can see nothing. Your own row is read-only
        — the database refuses a self-demotion even if this page is bypassed,
        because a club with no active Chief Editor cannot be repaired from the
        app.
      </p>

      {error && <p className="error">{error}</p>}

      {loading ? (
        <p className="empty">Loading staff…</p>
      ) : (
        <>
          <table className="member-table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Email</th>
                <th>Role</th>
                <th>Staffs</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {members.map((m) => {
                const isSelf = m.user_id === currentMember?.user_id
                const busy = savingId === m.id
                return (
                  <tr key={m.id} className={m.active ? '' : 'member-inactive'}>
                    <td>
                      {m.name || '—'}
                      {isSelf && <span className="hint"> (you)</span>}
                    </td>
                    <td>{m.email}</td>
                    <td>
                      {/* Not a disabled dropdown: a greyed control on your own row
                          reads as a broken page. The rule itself lives in Postgres
                          (20261201010000_member_self_change_guard.sql), so this is
                          only the explanation of a refusal that would happen anyway. */}
                      {isSelf ? (
                        <>
                          <span>{roleLabel(m.role)}</span>
                          <p className="hint staff-cell-note">
                            Your own role isn't yours to change
                          </p>
                        </>
                      ) : (
                        <select
                          value={m.role}
                          disabled={busy}
                          onChange={(e) =>
                            changeRole(m, e.target.value as MemberRole)
                          }
                        >
                          {MEMBER_ROLES.map((r) => (
                            <option key={r.value} value={r.value}>
                              {r.label}
                            </option>
                          ))}
                        </select>
                      )}
                    </td>
                    <td>
                      <div className="staff-chips">
                        {MEMBER_STAFFS.map((s) => {
                          const on = hasStaff(m.staffs, s.value)
                          return (
                            <button
                              key={s.value}
                              type="button"
                              className={`chip ${on ? 'chip-on' : ''}`}
                              aria-pressed={on}
                              title={
                                on
                                  ? `Remove ${m.name || m.email} from ${s.label}`
                                  : `Put ${m.name || m.email} on ${s.label}`
                              }
                              disabled={busy}
                              onClick={() => changeStaff(m, s.value)}
                            >
                              {s.label}
                            </button>
                          )
                        })}
                      </div>
                      <p className="hint staff-cell-note">
                        {m.staffs.length === 0
                          ? 'General staff — every genre'
                          : staffNamesFor(m.staffs)}
                      </p>
                    </td>
                    <td>
                      <span
                        className={`badge ${m.active ? 'badge-in-review' : 'badge-received'}`}
                      >
                        {m.active ? 'Active' : 'Inactive'}
                      </span>
                    </td>
                    <td>
                      {isSelf ? (
                        <span className="hint">Can't deactivate yourself</span>
                      ) : (
                        <button
                          type="button"
                          className="btn btn-small"
                          disabled={busy}
                          onClick={() => toggleActive(m)}
                        >
                          {m.active ? 'Deactivate' : 'Activate'}
                        </button>
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>

          <h3>Who's on each staff</h3>
          <p className="hint">
            Staffs are labels: they say who reads what, but they do not change
            what a reader can open. Everyone active still sees the whole queue.
          </p>
          <ul className="staff-summary">
            {staffGroups.map((group) => (
              <li key={group.slug}>
                <span className="staff-summary-label">{group.label}</span>
                {group.members.length === 0 ? (
                  <span className="hint">no one assigned yet</span>
                ) : (
                  group.members
                    .map(
                      (m) =>
                        `${m.name || m.email}${m.active ? '' : ' (inactive)'}`,
                    )
                    .join(', ')
                )}
              </li>
            ))}
          </ul>
        </>
      )}

      <h3>Recent activity</h3>
      {audit.length === 0 ? (
        <p className="empty">No staff changes yet.</p>
      ) : (
        <ul className="audit-list">
          {audit.map((entry) => (
            <li key={entry.id}>
              {describeAudit(entry, nameOf)}{' '}
              <span className="hint">
                {new Date(entry.created_at).toLocaleString()}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

export default MemberManager
