import { describe, expect, it } from 'vitest'
import { z } from 'zod'
import {
  fieldErrorsFrom,
  friendlyAuthError,
  MAX_EMAIL_LENGTH,
  MAX_NAME_LENGTH,
  MAX_PASSWORD_LENGTH,
  MIN_PASSWORD_LENGTH,
  newPasswordSchema,
  PASSWORD_RULE,
  signInSchema,
  signUpSchema,
} from './loginForm'

interface Parseable {
  safeParse: (
    value: unknown,
  ) =>
    | { success: true; data: unknown }
    | { success: false; error: { issues: Array<{ message: string }> } }
}

/** The messages a schema reports for a value, in order. */
function messages(schema: Parseable, value: unknown): string[] {
  const result = schema.safeParse(value)
  return result.success ? [] : result.error.issues.map((issue) => issue.message)
}

const good = {
  name: 'Alex Writer',
  email: 'alex@example.com',
  password: 'Kennings2026x',
}

describe('signUpSchema', () => {
  it('accepts a normal sign-up and trims the boxes', () => {
    const result = signUpSchema.safeParse({
      name: '  Alex Writer  ',
      email: '  alex@example.com  ',
      password: 'Kennings2026x',
    })
    expect(result.success).toBe(true)
    expect(result.data).toEqual(good)
  })

  // The reason the caps exist: `members.name` is shown in the Staff tab, and a
  // hand-rolled request has no reason to send more than a name.
  it('caps the name at the limit the database also enforces', () => {
    expect(
      messages(signUpSchema, { ...good, name: 'a'.repeat(MAX_NAME_LENGTH) }),
    ).toEqual([])

    expect(
      messages(signUpSchema, {
        ...good,
        name: 'a'.repeat(MAX_NAME_LENGTH + 1),
      }),
    ).toEqual([`Keep your name under ${MAX_NAME_LENGTH + 1} characters.`])
  })

  it('refuses a blank name', () => {
    expect(messages(signUpSchema, { ...good, name: '   ' })).toEqual([
      'Enter your name.',
    ])
  })

  // The whole point: `asdf` is typed by a person who will never get mail.
  it('refuses an address that does not look like one', () => {
    for (const email of ['asdf', 'asdf@', 'a@b', 'a b@example.com']) {
      expect(messages(signUpSchema, { ...good, email })).toEqual([
        "That doesn't look like an email address.",
      ])
    }
  })

  it('refuses a blank or over-long address', () => {
    // Zod reports every failed check, so a blank box fails both "required" and
    // "looks like an address". fieldErrorsFrom keeps the first, which is the
    // one that reads correctly under the box.
    expect(messages(signUpSchema, { ...good, email: '  ' })[0]).toBe(
      'Enter your email address.',
    )
    const long = `${'a'.repeat(MAX_EMAIL_LENGTH)}@example.com`
    expect(messages(signUpSchema, { ...good, email: long })[0]).toBe(
      'That address is too long.',
    )
  })
})

describe('the password rule', () => {
  it('accepts the password the demo accounts use', () => {
    expect(newPasswordSchema.safeParse('KenningsTest2026!').success).toBe(true)
  })

  it('refuses anything shorter than the minimum', () => {
    const short = 'Ab1'.padEnd(MIN_PASSWORD_LENGTH - 1, 'x')
    expect(messages(newPasswordSchema, short)).toEqual([PASSWORD_RULE])
  })

  it('demands a capital, a lowercase and a number', () => {
    for (const weak of ['alllowercase1', 'ALLUPPERCASE1', 'NoNumbersHere']) {
      expect(messages(newPasswordSchema, weak)).toEqual([PASSWORD_RULE])
    }
  })

  // bcrypt drops everything past 72 bytes, so a longer password would be
  // accepted and then behave like its first 72 characters.
  it('refuses a password a hash cannot hold', () => {
    const long = 'Aa1'.padEnd(MAX_PASSWORD_LENGTH + 1, 'x')
    expect(messages(newPasswordSchema, long)).toEqual([
      `Use ${MAX_PASSWORD_LENGTH} characters or fewer.`,
    ])
  })
})

describe('signInSchema', () => {
  // Regression guard. If sign-in ever enforces the new rule, every account
  // made before the change is locked out of itself.
  it('accepts a six-character password from the old policy', () => {
    expect(
      signInSchema.safeParse({ email: 'old@example.com', password: 'abc123' })
        .success,
    ).toBe(true)
  })

  it('still refuses an empty password or a bad address', () => {
    expect(
      messages(signInSchema, { email: 'old@example.com', password: '' }),
    ).toEqual(['Enter your password.'])
    expect(
      messages(signInSchema, { email: 'asdf', password: 'abc123' }),
    ).toEqual(["That doesn't look like an email address."])
  })
})

describe('fieldErrorsFrom', () => {
  it('keeps one message per box, keyed by the box', () => {
    const result = signUpSchema.safeParse({
      name: '',
      email: 'asdf',
      password: 'x',
    })
    expect(result.success).toBe(false)
    if (result.success) return

    expect(fieldErrorsFrom(result.error)).toEqual({
      name: 'Enter your name.',
      email: "That doesn't look like an email address.",
      password: PASSWORD_RULE,
    })
  })

  it('returns nothing when there is nothing to report', () => {
    expect(fieldErrorsFrom(new z.ZodError([]))).toEqual({})
  })
})

describe('friendlyAuthError', () => {
  it('translates the messages a person actually hits', () => {
    expect(friendlyAuthError('Invalid login credentials')).toBe(
      "That email and password don't match an account.",
    )
    expect(friendlyAuthError('Email not confirmed')).toBe(
      'Confirm your email first — look for the link we sent you.',
    )
    expect(friendlyAuthError('User already registered')).toBe(
      'That address already has an account. Sign in instead.',
    )
    expect(friendlyAuthError('Email rate limit exceeded')).toBe(
      'Too many attempts in a short time. Wait a few minutes and try again.',
    )
    expect(
      friendlyAuthError('Unable to validate email address: invalid format'),
    ).toBe("That doesn't look like an email address.")
  })

  it('turns the server password refusals into the one sentence', () => {
    expect(
      friendlyAuthError(
        'Password should contain at least one character of each: abcdefghijklmnopqrstuvwxyz, ABCDEFGHIJKLMNOPQRSTUVWXYZ, 0123456789.',
      ),
    ).toBe(PASSWORD_RULE)
    expect(friendlyAuthError('Password should be at least 8 characters.')).toBe(
      PASSWORD_RULE,
    )
    expect(
      friendlyAuthError(
        'New password should be different from the old password.',
      ),
    ).toBe('Choose a password you have not used on this account before.')
  })

  it('passes an unknown message through rather than hiding it', () => {
    expect(friendlyAuthError('Signups not allowed for this instance')).toBe(
      'Signups not allowed for this instance',
    )
    expect(friendlyAuthError('   ')).toBe('Something went wrong. Try again.')
  })
})
