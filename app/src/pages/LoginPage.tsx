import { useState } from 'react'
import type { FormEvent } from 'react'
import { Link, Navigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useAuth } from '../lib/auth'
import { landingFor } from '../lib/roles'
import { DEMO_ACCESS_ENABLED } from '../lib/demoMode'
import {
  fieldErrorsFrom,
  friendlyAuthError,
  MAX_NAME_LENGTH,
  signInSchema,
  signUpSchema,
  type FieldErrors,
  type FieldName,
} from '../lib/loginForm'
import PasswordField from '../components/PasswordField'
import DemoAccessBox from '../components/DemoAccessBox'

type Mode = 'signin' | 'signup'

function LoginPage() {
  const { session, member, memberLoading } = useAuth()
  const [mode, setMode] = useState<Mode>('signin')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  // Two levels on purpose: `error` is about the attempt (wrong password, too
  // many tries), `problems` is about a box. A message under the box it belongs
  // to is the one people actually read.
  const [error, setError] = useState<string | null>(null)
  const [problems, setProblems] = useState<FieldErrors>({})
  const [message, setMessage] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  // Signing in never navigates directly: a successful sign-in creates a
  // session, and the redirect below routes by role. That keeps one rule in one
  // place, so a Reader cannot be sent to /editor by a stale call site.
  if (session) {
    if (memberLoading) {
      return <p className="page empty">Loading your account…</p>
    }
    return <Navigate to={landingFor(member?.role ?? null)} replace />
  }

  /** Clear one box's complaint as soon as it is being edited. */
  const clearProblem = (field: FieldName) =>
    setProblems((prev) =>
      prev[field] ? { ...prev, [field]: undefined } : prev,
    )

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    setMessage(null)
    setProblems({})

    if (mode === 'signup') {
      // The rules in lib/loginForm.ts, applied before a request goes out: a
      // typo'd address cannot be confirmed later (see the note there), and the
      // length caps keep `members.name` a name. Trimming happens in the schema.
      const parsed = signUpSchema.safeParse({ name, email, password })
      if (!parsed.success) {
        setProblems(fieldErrorsFrom(parsed.error))
        return
      }

      setLoading(true)
      const { error } = await supabase.auth.signUp({
        email: parsed.data.email,
        password: parsed.data.password,
        options: { data: { name: parsed.data.name } },
      })
      setLoading(false)
      if (error) {
        setError(friendlyAuthError(error.message))
        return
      }
      setMode('signin')
      setMessage('Account created — now sign in below.')
      return
    }

    const parsed = signInSchema.safeParse({ email, password })
    if (!parsed.success) {
      setProblems(fieldErrorsFrom(parsed.error))
      return
    }

    setLoading(true)
    const { error } = await supabase.auth.signInWithPassword({
      email: parsed.data.email,
      password: parsed.data.password,
    })
    setLoading(false)
    if (error) setError(friendlyAuthError(error.message))
  }

  // One-click sign-in for the published demo accounts. This page never sees the
  // credentials: DemoAccessBox owns them, and it disappears from a live build
  // (see lib/demoMode.ts).
  const signInAs = async (accountEmail: string, accountPassword: string) => {
    setError(null)
    setMessage(null)
    setProblems({})
    setLoading(true)
    const { error } = await supabase.auth.signInWithPassword({
      email: accountEmail,
      password: accountPassword,
    })
    setLoading(false)
    if (error) setError(friendlyAuthError(error.message))
  }

  // Switching tabs drops the previous attempt's messages: a complaint about the
  // sign-in password would otherwise sit under the sign-up password box, where
  // it is technically still true and still misleading.
  const switchMode = (next: Mode) => {
    setMode(next)
    setError(null)
    setMessage(null)
    setProblems({})
  }

  return (
    <div className="page">
      <h1>Staff sign in</h1>
      <p className="lede">
        Readers and editors sign in here. Writers who submit work don't need an
        account.
      </p>

      <div className="tabs">
        <button
          type="button"
          className={`tab ${mode === 'signin' ? 'active' : ''}`}
          onClick={() => switchMode('signin')}
        >
          Sign in
        </button>
        <button
          type="button"
          className={`tab ${mode === 'signup' ? 'active' : ''}`}
          onClick={() => switchMode('signup')}
        >
          Create account
        </button>
      </div>

      {/* noValidate: the browser's own bubble would pre-empt the messages below,
          and its wording differs on every browser. The schema is the one voice. */}
      <form className="form" onSubmit={onSubmit} noValidate>
        {mode === 'signup' && (
          <div className="field">
            <label htmlFor="auth-name">Your name</label>
            <input
              id="auth-name"
              type="text"
              value={name}
              onChange={(e) => {
                setName(e.target.value)
                clearProblem('name')
              }}
              autoComplete="name"
              maxLength={MAX_NAME_LENGTH}
              required
              aria-invalid={problems.name ? 'true' : undefined}
              aria-describedby={problems.name ? 'auth-name-error' : undefined}
            />
            {problems.name && (
              <p className="error" id="auth-name-error">
                {problems.name}
              </p>
            )}
          </div>
        )}
        <div className="field">
          <label htmlFor="auth-email">Email</label>
          <input
            id="auth-email"
            type="email"
            value={email}
            onChange={(e) => {
              setEmail(e.target.value)
              clearProblem('email')
            }}
            autoComplete="email"
            spellCheck={false}
            required
            aria-invalid={problems.email ? 'true' : undefined}
            aria-describedby={problems.email ? 'auth-email-error' : undefined}
          />
          {problems.email && (
            <p className="error" id="auth-email-error">
              {problems.email}
            </p>
          )}
        </div>
        <PasswordField
          label="Password"
          value={password}
          onChange={(value) => {
            setPassword(value)
            clearProblem('password')
          }}
          autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
          required
          error={problems.password}
        />
        {mode === 'signup' && (
          <p className="hint">
            New accounts join as a Reader. A Chief Editor can raise anyone's role
            from the Staff tab.
          </p>
        )}
        {error && <p className="error">{error}</p>}
        {message && <p className="hint">{message}</p>}
        <button type="submit" className="btn" disabled={loading}>
          {loading
            ? 'Please wait…'
            : mode === 'signup'
              ? 'Create account'
              : 'Sign in'}
        </button>
      </form>
      {mode === 'signin' && (
        <p className="back-link">
          <Link to="/forgot-password">Forgot your password?</Link>
        </p>
      )}

      {mode === 'signin' && DEMO_ACCESS_ENABLED && (
        <DemoAccessBox onPick={signInAs} disabled={loading} />
      )}

      <p className="back-link">
        <Link to="/">← Back to home</Link>
      </p>
    </div>
  )
}

export default LoginPage
