import { expect, test } from '@playwright/test'

// The sign-in and sign-up boxes against their own rules (lib/loginForm.ts).
//
// Every value typed here is deliberately invalid, so the request that would
// create an account is never sent — and the network assertion proves it rather
// than trusting the page. That keeps this spec inside the read-only rule the
// suites live by (AGENTS.md §7): if validation ever regresses, the spec fails on
// a request count instead of quietly adding a stranger's account to the live
// project.

/** Requests that would write a row into auth.users. */
function watchSignupAttempts(page: import('@playwright/test').Page) {
  const attempts: string[] = []
  page.on('request', (request) => {
    if (/\/auth\/v1\/(signup|token)/.test(request.url())) {
      attempts.push(`${request.method()} ${request.url()}`)
    }
  })
  return attempts
}

test('a made-up address never leaves the browser', async ({ page }) => {
  const attempts = watchSignupAttempts(page)

  await page.goto('/login')
  await page.getByRole('button', { name: 'Create account' }).click()

  // The tab and the submit button share a name; only one is in the form.
  const submit = page
    .locator('form')
    .getByRole('button', { name: 'Create account' })

  await page.getByLabel('Your name').fill('asdf')
  await page.getByLabel('Email').fill('asdf')
  await page.getByLabel('Password', { exact: true }).fill('short')
  await submit.click()

  await expect(
    page.getByText("That doesn't look like an email address."),
  ).toBeVisible()
  await expect(
    page.getByText(
      'Use at least 8 characters, with a capital letter, a lowercase letter, and a number.',
    ),
  ).toBeVisible()

  // The one assertion that matters: nothing was asked of Supabase.
  expect(attempts).toEqual([])
})

test('the message sits under its own box and clears when it is edited', async ({
  page,
}) => {
  await page.goto('/login')
  await page.getByRole('button', { name: 'Create account' }).click()

  const email = page.getByLabel('Email')
  await email.fill('asdf')

  await page
    .locator('form')
    .getByRole('button', { name: 'Create account' })
    .click()

  const problem = page.getByText("That doesn't look like an email address.")
  await expect(problem).toBeVisible()

  // Marked invalid for a screen reader, and tied to the message by id rather
  // than by adjacency.
  await expect(email).toHaveAttribute('aria-invalid', 'true')
  const describedBy = await email.getAttribute('aria-describedby')
  expect(describedBy).toBe('auth-email-error')
  await expect(page.locator('#auth-email-error')).toBeVisible()

  // Typing again drops the complaint instead of leaving it there while the
  // person fixes it.
  await email.fill('asdf@example.com')
  await expect(problem).toHaveCount(0)
})

test('signing in with an empty password asks for one, without a request', async ({
  page,
}) => {
  const attempts = watchSignupAttempts(page)

  await page.goto('/login')
  await page.getByLabel('Email').fill('kennings.reader@example.com')
  await page.locator('form button[type=submit]').click()

  await expect(page.getByText('Enter your password.')).toBeVisible()
  expect(attempts).toEqual([])
})

test.describe('at phone width', () => {
  // The app is opened on phones (AGENTS.md §7), and the password rule is the
  // longest sentence on the page. A message that pushes the layout sideways is
  // the regression this catches.
  test.use({ viewport: { width: 390, height: 844 } })

  test('the longest message does not push the page sideways', async ({
    page,
  }) => {
    await page.goto('/login')
    await page.getByRole('button', { name: 'Create account' }).click()
    await page.getByLabel('Password', { exact: true }).fill('short')
    await page
      .locator('form')
      .getByRole('button', { name: 'Create account' })
      .click()

    await expect(
      page.getByText(/Use at least 8 characters, with a capital letter/),
    ).toBeVisible()

    const overflow = await page.evaluate(
      () =>
        document.documentElement.scrollWidth -
        document.documentElement.clientWidth,
    )
    expect(overflow).toBeLessThanOrEqual(0)
  })
})
