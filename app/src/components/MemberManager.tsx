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

function describeAudit(entry: MemberAuditEntry, nameOf: (id: string | null) => string) {
  const actor = nameOf(entry.actor_id)
  const target = nameOf(entry.target_user_id)
  if (entry.action === 'role_change') {
    return `${actor} changed ${target} to ${roleLabel(entry.new_value ?? '')}`
  }
  if (entry.action === 'deactivate') return `${actor} deactivated ${target}`
  if (entry.action === 'reactivate') return `${actor} reactivated ${target}`
  if (entry.action === 'staff_change') {
    const staffs = staffNamesFromCsv(entry.new_value)
    return staffs
      ? `${actor} put ${target} on ${staffs}`
      : `${actor} took ${target} off every staff`
  }
  return `${actor} updated ${target}`
}

function MemberManager() {
  const { member: currentMember } = useAuth()
  const isChief = canManageMembers(currentMember?.role)

  const [members, setMembers] = useState<Member[]>([])
  const [audit, setAudit] = useState<MemberAuditEntry[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [savingId, setSavingId] = useState<string | null>(null)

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
    setMembers(
      (data ?? []).map((m) => ({ ...m, staffs: m.staffs ?? [] })),
    )

    const { data: log } = await supabase
      .from('member_audit')
      .select('id, actor_id, target_user_id, action, old_value, new_value, created_at')
      .order('created_at', { ascending: false })
      .limit(20)
    setAudit(log ?? [])

    setLoading(false)
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const nameOf = (userId: string | null) =>
    members.find((m) => m.user_id === userId)?.name ??
    (userId && userId === currentMember?.user_id ? currentMember?.name : null) ??
    'someone'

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

  const toggleActive = async (target: Member) => {
    setSavingId(target.id)
    const previous = members
    setMembers(
      members.map((m) => (m.id === target.id ? { ...m, active: !m.active } : m)),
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
        <p className="empty">
          Only the Chief Editor can manage staff.
        </p>
      </div>
    )
  }

  const staffGroups = groupByStaff(members)

  return (
    <div className="members">
      <h2>Staff</h2>
      <p className="hint">
        Change roles or deactivate members. Deactivating is a soft delete —
        their history is kept, but they lose access immediately. New sign-ups
        arrive <strong>inactive</strong>: activating one is how you approve a
        reader, and until you do they can see nothing. Your own row is
        read-only — the database refuses a self-demotion even if this page is
        bypassed, because a club with no active Chief Editor cannot be repaired
        from the app.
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
                    .map((m) => `${m.name || m.email}${m.active ? '' : ' (inactive)'}`)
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
