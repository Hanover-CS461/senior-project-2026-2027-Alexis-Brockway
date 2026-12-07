import { expect, test } from '@playwright/test'

// Browser-level proof that role gating holds once someone is signed in:
// a Reader is stopped at the editor door, the Chief Editor walks through.
//
// Credentials come from app/.env.test (see .env.test.example). When they are
// absent, the spec is skipped.

const hasCreds = Boolean(
  process.env.TEST_READER_EMAIL &&
    process.env.TEST_READER_PASSWORD &&
    process.env.TEST_CHIEF_EMAIL &&
    process.env.TEST_CHIEF_PASSWORD,
)

async function signIn(
  page: import('@playwright/test').Page,
  email: string,
  password: string,
) {
  await page.goto('/login')
  await page.getByLabel('Email').fill(email)
  // exact: getByLabel matches on a substring, so a bare 'Password' also hits
  // the "Show password" toggle that sits beside the field.
  await page.getByLabel('Password', { exact: true }).fill(password)
  await page.locator('form button[type="submit"]').click()

  // click() resolves the moment the event is dispatched, not when the
  // sign-in round-trip finishes — so a caller that navigates next can reload
  // the app before the session is persisted, and RequireAuth then bounces
  // (correctly) to /login. Wait for the post-login redirect instead.
  await expect(page).not.toHaveURL(/\/login$/)
}

test.describe('authenticated roles', () => {
  test.skip(!hasCreds, 'TEST_* credentials not set (see app/.env.test.example)')

  test('a reader lands in the queue, and is stopped at the editor door', async ({
    page,
  }) => {
    await signIn(
      page,
      process.env.TEST_READER_EMAIL!,
      process.env.TEST_READER_PASSWORD!,
    )

    // Sign-in routes by role. A Reader used to land on /editor and be told they
    // had no business there — correct, but a dead end on their first click.
    await expect(page).toHaveURL(/\/reader$/)

    await page.goto('/editor')
    await expect(
      page.getByText('You need an editor role to view this page.'),
    ).toBeVisible()
    await expect(
      page.getByRole('link', { name: 'Go to your reader queue →' }),
    ).toBeVisible()
  })

  test('the chief editor reaches the dashboard', async ({ page }) => {
    await signIn(
      page,
      process.env.TEST_CHIEF_EMAIL!,
      process.env.TEST_CHIEF_PASSWORD!,
    )
    await expect(
      page.getByRole('heading', { name: 'Editor dashboard' }),
    ).toBeVisible()
  })

  test('a signed-in reader sees the queue but never author identity', async ({
    page,
  }) => {
    await signIn(
      page,
      process.env.TEST_READER_EMAIL!,
      process.env.TEST_READER_PASSWORD!,
    )
    await page.goto('/reader')
    await expect(
      page.getByRole('heading', { name: 'Reader queue' }),
    ).toBeVisible()

    // The seeded demo authors. A reader must not see any of them, because
    // readers have no SELECT policy on `authors` at all — this asserts the
    // database boundary through the UI, not a hidden CSS class.
    const body = await page.locator('body').innerText()
    for (const name of [
      'Margaret Okafor',
      'David Reyes',
      'Priya Natarajan',
      'Amelia Chen',
      'Jonas Weber',
      'Sienna Brooks',
    ]) {
      expect(body).not.toContain(name)
    }
  })

  test('the chief editor sees which genre staff each member is on', async ({
    page,
  }) => {
    await signIn(
      page,
      process.env.TEST_CHIEF_EMAIL!,
      process.env.TEST_CHIEF_PASSWORD!,
    )
    await expect(
      page.getByRole('heading', { name: 'Editor dashboard' }),
    ).toBeVisible()

    await page.getByRole('button', { name: 'Staff' }).click()
    // exact: a substring match also hits the "Who's on each staff" heading
    // below the table, which is a strict-mode violation.
    await expect(
      page.getByRole('heading', { name: 'Staff', exact: true }),
    ).toBeVisible()

    // Read-only: the chips are the assignment control, and below the table the
    // same data is summarised as "who is on each staff". Both read `staffs`
    // from the members row, so this fails loudly if the migration adding that
    // column has not been applied.
    await expect(
      page.getByRole('heading', { name: "Who's on each staff" }),
    ).toBeVisible()
    await expect(
      page.getByRole('button', { name: 'Fiction' }).first(),
    ).toBeVisible()
    await expect(
      page.getByRole('button', { name: 'Photography & Visual Art' }).first(),
    ).toBeVisible()
  })

  test('the chief editor cannot change their own role from the Staff tab', async ({
    page,
  }) => {
    await signIn(
      page,
      process.env.TEST_CHIEF_EMAIL!,
      process.env.TEST_CHIEF_PASSWORD!,
    )
    await page.getByRole('button', { name: 'Staff' }).click()

    // Read-only: nothing is clicked that writes. The row marked "(you)" shows
    // the role as text with the reason, and the Deactivate button is replaced by
    // a sentence — a disabled control on your own row read as a broken page.
    const selfRow = page.locator('tr', { hasText: '(you)' })
    await expect(selfRow).toHaveCount(1)
    await expect(selfRow.locator('select')).toHaveCount(0)
    await expect(
      selfRow.getByText("Your own role isn't yours to change"),
    ).toBeVisible()
    await expect(
      selfRow.getByRole('button', { name: 'Deactivate' }),
    ).toHaveCount(0)
    await expect(selfRow.getByText("Can't deactivate yourself")).toBeVisible()

    // Everyone else still gets the control this row lost.
    await expect(page.locator('tbody select').first()).toBeVisible()
  })

  test('the chief editor can hand a piece to readers', async ({ page }) => {
    await signIn(
      page,
      process.env.TEST_CHIEF_EMAIL!,
      process.env.TEST_CHIEF_PASSWORD!,
    )

    // A seeded submission. Read-only: the panel, the reader picker and the
    // staff shortcut all render, and nothing is written.
    await page.goto('/editor/a1111111-1111-4111-8111-111111111111')

    await expect(page.getByRole('heading', { name: 'Reading' })).toBeVisible()
    await expect(page.getByLabel('Add a reader')).toBeVisible()
    await expect(
      page.getByRole('button', { name: 'Assign', exact: true }),
    ).toBeVisible()
  })

  test('the chief editor can open the letter queue', async ({ page }) => {
    await signIn(
      page,
      process.env.TEST_CHIEF_EMAIL!,
      process.env.TEST_CHIEF_PASSWORD!,
    )
    await expect(
      page.getByRole('heading', { name: 'Editor dashboard' }),
    ).toBeVisible()

    await page.getByRole('button', { name: 'Letters' }).click()
    await expect(page.getByRole('heading', { name: 'Letters' })).toBeVisible()

    // Read-only: nothing here presses Send, because a send is a real email to
    // a real writer. What this proves is that the panel opened the queue and
    // rendered its controls — which only happens when the email_outbox
    // migration is in the database (without it the panel shows an error and
    // there is no Send button at all).
    //
    // The count is deliberately not asserted: a submission or a decision in
    // the live project legitimately changes it, and this suite runs against
    // that same project (decision 12).
    await expect(
      page.getByRole('button', { name: /Send \d+ letters?/ }),
    ).toBeVisible()
    await expect(page.getByRole('button', { name: 'Preview' })).toBeVisible()
  })

  test('the chief editor can export the submissions as CSV', async ({
    page,
  }) => {
    await signIn(
      page,
      process.env.TEST_CHIEF_EMAIL!,
      process.env.TEST_CHIEF_PASSWORD!,
    )
    await expect(
      page.getByRole('heading', { name: 'Editor dashboard' }),
    ).toBeVisible()

    await page.getByRole('button', { name: 'Export' }).click()

    // Read-only: the export is a set of GETs through the signed-in session, so
    // this proves the club can get its data out without mutating anything.
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'Download Submissions as CSV' }).click(),
    ])

    expect(download.suggestedFilename()).toMatch(
      /^kennings-submissions-\d{4}-\d{2}-\d{2}\.csv$/,
    )
    await expect(
      page.getByText(/Downloaded kennings-submissions-/),
    ).toBeVisible()
  })

  test('a signed-in member is told to sign out before submitting', async ({
    page,
  }) => {
    await signIn(
      page,
      process.env.TEST_READER_EMAIL!,
      process.env.TEST_READER_PASSWORD!,
    )

    await page.goto('/submit?genre=fiction')

    // The public form writes through policies granted to `anon` only, so a
    // signed-in visitor is refused by the database with "new row violates
    // row-level security policy" (42501). The page has to say that in words,
    // and it must not render a form whose Submit button can only fail.
    await expect(
      page.getByRole('heading', { name: "You can't submit while signed in" }),
    ).toBeVisible()
    await expect(
      page.getByRole('button', { name: 'Submit', exact: true }),
    ).toHaveCount(0)

    // Signing out is the whole fix, and it must not lose the genre: the form
    // comes back on the same URL. Read-only — nothing is submitted.
    await page.getByRole('button', { name: 'Sign out and submit' }).click()
    await expect(
      page.getByRole('heading', { name: 'Fiction Submission' }),
    ).toBeVisible()
    await expect(
      page.getByRole('button', { name: 'Submit', exact: true }),
    ).toBeVisible()
  })
})
