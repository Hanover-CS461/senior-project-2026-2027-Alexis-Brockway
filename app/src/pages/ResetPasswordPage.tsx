import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { Link, Navigate } from 'react-router-dom'
import { authLinkError, supabase } from '../lib/supabase'
import { friendlyAuthLinkError } from '../lib/authLink'
import { useAuth } from '../lib/auth'
import { isEditorRole } from '../lib/roles'
import {
  friendlyAuthError,
  MIN_PASSWORD_LENGTH,
  newPasswordSchema,
} from '../lib/loginForm'
import PasswordField from '../components/PasswordField'

// The same rule the sign-up form applies (lib/loginForm.ts), which mirrors
// `[auth] password_requirements` in app/supabase/config.toml and its minimum.
// Checking it here turns a server error into a sentence next to the field.
const PASSWORD_FALLBACK = `Use at least ${MIN_PASSWORD_LENGTH} characters.`

/**
 * Step 2 of password recovery, and also a plain "change my password" page for
 * anyone already signed in.
 *
 * Arriving from the email means supabase-js has already exchanged the token for
 * a session, so `session` is set. Arriving with no session means the link was
 * already used or has expired.
 */
function ResetPasswordPage() {
  const { session, loading, member, acknowledgeRecovery } = useAuth()
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState(false)

  // Drop the dead #error=… fragment so a reload doesn't repeat the message.
  useEffect(() => {
    if (!authLinkError) return
    window.history.replaceState(
      null,
      '',
      window.location.pathname + window.location.search,
    )
  }, [])

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)

    const parsed = newPasswordSchema.safeParse(password)
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? PASSWORD_FALLBACK)
      return
    }
    if (password !== confirm) {
      setError('The two passwords do not match.')
      return
    }

    setBusy(true)
    const { error } = await supabase.auth.updateUser({ password })
    setBusy(false)

    if (error) {
      setError(friendlyAuthError(error.message))
      return
    }

    acknowledgeRecovery()
    setDone(true)
  }

  if (authLinkError) {
    return (
      <div className="page">
        <h1>That link didn't work</h1>
        <p className="lede">{friendlyAuthLinkError(authLinkError)}</p>
        <p className="hint">
          A reset link is used up the moment it is opened — even if the page
          that loaded was the wrong one, or the browser never reached the
          server. Asking again is the only fix.
        </p>
        <p className="back-link">
          <Link to="/forgot-password">Send a new reset link</Link>
        </p>
      </div>
    )
  }

  if (loading) {
    return <p className="page empty">Checking your link…</p>
  }

  if (!session) {
    return (
      <div className="page">
        <h1>That link has expired</h1>
        <p className="lede">
          Reset links are good for one hour and work only once. Request a fresh
          one and it will take you straight here.
        </p>
        <p className="back-link">
          <Link to="/forgot-password">Send a new reset link</Link>
        </p>
      </div>
    )
  }

  if (done) {
    return (
      <Navigate
        to={isEditorRole(member?.role) ? '/editor' : '/reader'}
        replace
      />
    )
  }

  return (
    <div className="page">
      <h1>Set a new password</h1>
      <p className="lede">
        Signed in as {session.user.email}. Choose something you'll remember — at
        least eight characters, with a capital letter, a lowercase letter, and a
        number.
      </p>

      <form className="form" onSubmit={onSubmit}>
        <PasswordField
          label="New password"
          value={password}
          onChange={setPassword}
          autoComplete="new-password"
          required
        />
        <PasswordField
          label="Repeat it"
          value={confirm}
          onChange={setConfirm}
          autoComplete="new-password"
          required
        />
        {error && <p className="error">{error}</p>}
        <button type="submit" className="btn" disabled={busy}>
          {busy ? 'Saving…' : 'Save new password'}
        </button>
      </form>

      <p className="back-link">
        <Link to="/login">← Back to sign in</Link>
      </p>
    </div>
  )
}

export default ResetPasswordPage
