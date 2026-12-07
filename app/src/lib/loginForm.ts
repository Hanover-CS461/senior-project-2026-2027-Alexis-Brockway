import { z } from 'zod'

/**
 * The rules the sign-in and sign-up boxes enforce before a request leaves the
 * browser.
 *
 * What these rules are NOT: they are not the security boundary (RLS is, see
 * AGENTS.md §6), and they cannot prove an address exists. Typing `<script>` or
 * `'; drop table submissions; --` into the email box was never an attack on this
 * app — the value travels as data to PostgREST, never glued into SQL, and React
 * prints it as text rather than running it. Nothing here is load-bearing for
 * that; it was already true.
 *
 * What they are for:
 *
 *  - A tidy, honest address. Email confirmation is deliberately still off (the
 *    built-in mailer is rate-limited and does not reliably reach a stranger), so
 *    a typo'd address cannot be confirmed later and cannot be recovered — the
 *    person is simply locked out. Catching it while they are still looking at
 *    the field is the cheap fix.
 *
 *  - A name is a name. `members.name` is shown to the Chief in the Staff tab, and
 *    a hand-rolled request has no reason to send four megabytes into it. The caps
 *    here are matched by a CHECK constraint in
 *    `20261201000000_member_text_limits.sql`, so the database agrees.
 *
 *  - One password rule, in two places. `MIN_PASSWORD_LENGTH` and the complexity
 *    test mirror `[auth] password_requirements` in `app/supabase/config.toml`.
 *    When the app enforces the same rule as the server, a refusal reads as a
 *    sentence next to the field instead of "Password should contain at least one
 *    character of each: abcdefghijklmnopqrstuvwxyz, …".
 */

/** Mirrors `minimum_password_length` in app/supabase/config.toml. */
export const MIN_PASSWORD_LENGTH = 8

/**
 * bcrypt hashes the first 72 bytes and silently drops the rest, so a 100-character
 * password would *look* accepted and then behave like a 72-character one. Refusing
 * the longer one is kinder than quietly truncating it.
 */
export const MAX_PASSWORD_LENGTH = 72

/** The longest address the mail standards allow; also the CHECK on `members.email`. */
export const MAX_EMAIL_LENGTH = 254

/** Also the CHECK on `members.name`. */
export const MAX_NAME_LENGTH = 100

/** One sentence, used by the form and by the server-error translator below. */
export const PASSWORD_RULE = `Use at least ${MIN_PASSWORD_LENGTH} characters, with a capital letter, a lowercase letter, and a number.`

const emailField = z
  .string()
  .trim()
  .min(1, 'Enter your email address.')
  .max(MAX_EMAIL_LENGTH, 'That address is too long.')
  .email("That doesn't look like an email address.")

const nameField = z
  .string()
  .trim()
  .min(1, 'Enter your name.')
  .max(
    MAX_NAME_LENGTH,
    `Keep your name under ${MAX_NAME_LENGTH + 1} characters.`,
  )

/**
 * A password that is being *created*: length, a ceiling, and the complexity the
 * server is configured to demand.
 */
export const newPasswordSchema = z
  .string()
  .min(MIN_PASSWORD_LENGTH, PASSWORD_RULE)
  .max(MAX_PASSWORD_LENGTH, `Use ${MAX_PASSWORD_LENGTH} characters or fewer.`)
  .refine((value) => /[a-z]/.test(value), PASSWORD_RULE)
  .refine((value) => /[A-Z]/.test(value), PASSWORD_RULE)
  .refine((value) => /[0-9]/.test(value), PASSWORD_RULE)

export const signUpSchema = z.object({
  name: nameField,
  email: emailField,
  password: newPasswordSchema,
})

/**
 * Signing in checks only that a password was typed.
 *
 * Deliberately no length rule: accounts created under the old six-character
 * policy still exist, and telling a member who can sign in that their password
 * is too short to type would lock them out of their own account. The rules
 * belong to account creation, which is the one moment they can be met.
 */
export const signInSchema = z.object({
  email: emailField,
  password: z.string().min(1, 'Enter your password.'),
})

export type FieldName = 'name' | 'email' | 'password'
export type FieldErrors = Partial<Record<FieldName, string>>

/** First message per field, ready to render under the input it belongs to. */
export function fieldErrorsFrom(error: z.ZodError): FieldErrors {
  const out: FieldErrors = {}
  for (const issue of error.issues) {
    const key = issue.path[0]
    if (typeof key !== 'string') continue
    if (!(key in out)) out[key as FieldName] = issue.message
  }
  return out
}

/**
 * Turn Supabase's auth messages into something a staff member can act on.
 *
 * The raw strings are written for developers ("Invalid login credentials"), and
 * a few of them are actively unhelpful in a form ("Unable to validate email
 * address: invalid format"). Anything unrecognised is passed through rather than
 * replaced with a shrug, because a message we do not understand is still better
 * evidence than "Something went wrong".
 */
export function friendlyAuthError(raw: string): string {
  const message = raw.trim()

  if (/invalid login credentials/i.test(message)) {
    return "That email and password don't match an account."
  }
  if (/email not confirmed/i.test(message)) {
    return 'Confirm your email first — look for the link we sent you.'
  }
  if (/already registered/i.test(message)) {
    return 'That address already has an account. Sign in instead.'
  }
  if (/rate limit|too many|429/i.test(message)) {
    return 'Too many attempts in a short time. Wait a few minutes and try again.'
  }
  if (/invalid format|unable to validate email/i.test(message)) {
    return "That doesn't look like an email address."
  }
  if (/different from the old password/i.test(message)) {
    return 'Choose a password you have not used on this account before.'
  }
  // The server's own policy refusals: "Password should be at least 6 characters.",
  // "Password should contain at least one character of each: …", "Weak password".
  if (/weak password|password should|password is too short/i.test(message)) {
    return PASSWORD_RULE
  }

  return message || 'Something went wrong. Try again.'
}
