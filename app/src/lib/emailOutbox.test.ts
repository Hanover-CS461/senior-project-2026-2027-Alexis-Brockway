import { beforeEach, describe, expect, it, vi } from 'vitest'

// The app talks to the function through one call, so a fake is enough here and
// no network is involved.
const invoke = vi.fn()

vi.mock('./supabase', () => ({
  supabase: {
    from: vi.fn(),
    functions: { invoke: (...args: unknown[]) => invoke(...args) },
  },
}))

const { sendLetters } = await import('./emailOutbox')

function answer(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

beforeEach(() => {
  invoke.mockReset()
})

describe('what a failed send tells the editor', () => {
  it('names the real cause when the browser never reached the function', async () => {
    // No `context` on the error: this is the shape supabase-js produces when
    // fetch itself rejects. It says "Failed to send a request to the Edge
    // Function", which sounds like the internet and is usually an undeployed
    // function. Dec 7, 2026: that wording sent us hunting a network problem.
    invoke.mockResolvedValue({
      data: null,
      error: new Error('Failed to send a request to the Edge Function'),
    })

    const { result, error } = await sendLetters({ dryRun: true })

    expect(result).toBeNull()
    expect(error).toContain('has not been deployed')
    expect(error).not.toContain('Failed to send a request')
    expect(invoke).toHaveBeenCalledWith('send-letters', {
      body: { dryRun: true, submissionId: undefined },
    })
  })

  it('reads a 404 as "not switched on yet"', async () => {
    invoke.mockResolvedValue({
      data: null,
      error: Object.assign(new Error('bad request'), {
        context: answer(404, {
          code: 'NOT_FOUND',
          message: 'Requested function was not found',
        }),
      }),
    })

    const { error } = await sendLetters()

    expect(error).toContain('not switched on yet')
  })

  it('passes the function\u2019s own refusal through unchanged', async () => {
    // The 403 from the database gate: "Only an active editor may send letters."
    invoke.mockResolvedValue({
      data: null,
      error: Object.assign(new Error('forbidden'), {
        context: answer(403, {
          error: 'Only an active editor may send letters.',
        }),
      }),
    })

    const { error } = await sendLetters()

    expect(error).toBe('Only an active editor may send letters.')
  })

  it('returns the queue summary when the function answers', async () => {
    const payload = {
      dryRun: true,
      sent: 0,
      failed: 0,
      skipped: 0,
      letters: [],
    }
    invoke.mockResolvedValue({ data: payload, error: null })

    const { result, error } = await sendLetters({ dryRun: true })

    expect(error).toBeNull()
    expect(result).toEqual(payload)
  })
})
