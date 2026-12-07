import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import MemberManager from '../components/MemberManager'
import ExportPanel from '../components/ExportPanel'
import LetterOutbox from '../components/LetterOutbox'
import { STATUSES, badgeClass } from '../lib/statuses'

/** "All" plus every workflow status — the filter row above the queue. */
type Filter = 'All' | string

/** The four tabs. One component, four views, no routing. */
type View = 'queue' | 'letters' | 'staff' | 'export'

const statuses: Filter[] = ['All', ...STATUSES.map((s) => s.value)]

interface QueueItem {
  id: string
  title: string
  genre: string
  status: string
  hanover_student: boolean
  author_name: string | null
  created_at: string
}

/**
 * The editor's front door: every submission the club owns, with the author's
 * name attached, plus the three tools an editor needs — the letter queue, the
 * staff list, and CSV export.
 *
 * All four live behind tabs rather than separate routes because this is the
 * page an editor keeps open during a reading period; moving between the queue
 * and the letters should not cost a navigation.
 *
 * This is the ONLY screen that shows an author's name beside a manuscript.
 * It works because editors may read `authors`; a reader opening the same URL
 * gets a 403 from RLS, which is what makes blind review structural rather than
 * a matter of which links the nav happens to render.
 */
function EditorDashboardPage() {
  const [view, setView] = useState<View>('queue')
  const [status, setStatus] = useState<Filter>('All')
  const [items, setItems] = useState<QueueItem[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    // Guards against setting state after the tab is closed or the component
    // unmounts mid-fetch — React would warn, and the late write could land on
    // a newer render.
    let cancelled = false

    const load = async () => {
      setLoading(true)

      // Two plain queries instead of one embedded select. `authors` is a
      // separate table precisely so RLS can hide it from readers, and fetching
      // it on its own line keeps the identity read visible — if this query ever
      // returns nothing, the queue below still renders, just with "Unknown
      // author" instead of names.
      const { data: submissions, error } = await supabase
        .from('submissions')
        .select('id, title, genre, status, hanover_student, created_at')
        .order('created_at', { ascending: false })

      const { data: authors } = await supabase
        .from('authors')
        .select('submission_id, name')

      if (cancelled) return

      if (error) {
        setError(error.message)
        setItems([])
      } else {
        // Index the names by submission so the merge below is one pass, not a
        // nested `find` for every row.
        const nameBySubmission = new Map<string, string>()
        for (const a of authors ?? []) {
          nameBySubmission.set(a.submission_id, a.name)
        }
        setItems(
          (submissions ?? []).map((s) => ({
            ...s,
            author_name: nameBySubmission.get(s.id) ?? null,
          })),
        )
      }
      setLoading(false)
    }

    load()
    return () => {
      cancelled = true
    }
  }, [])

  // Filtering happens in the browser, not in a second query: the dashboard
  // already holds every row, and a status tab should feel instant.
  const filtered =
    status === 'All' ? items : items.filter((s) => s.status === status)

  return (
    <div className="page">
      <h1>Editor dashboard</h1>
      <p className="lede">
        Full view — author identity is visible here. Only the managing editor
        role can see this.
      </p>

      <div className="tabs">
        <button
          type="button"
          className={`tab ${view === 'queue' ? 'active' : ''}`}
          onClick={() => setView('queue')}
        >
          Queue
        </button>
        <button
          type="button"
          className={`tab ${view === 'letters' ? 'active' : ''}`}
          onClick={() => setView('letters')}
        >
          Letters
        </button>
        <button
          type="button"
          className={`tab ${view === 'staff' ? 'active' : ''}`}
          onClick={() => setView('staff')}
        >
          Staff
        </button>
        <button
          type="button"
          className={`tab ${view === 'export' ? 'active' : ''}`}
          onClick={() => setView('export')}
        >
          Export
        </button>
      </div>

      {/* The `view` state is a union type, so adding a fifth tab forces a
          change here — TypeScript will not let it fall through silently. */}
      {view === 'letters' ? (
        <LetterOutbox />
      ) : view === 'staff' ? (
        <MemberManager />
      ) : view === 'export' ? (
        <ExportPanel />
      ) : (
        <>
          <div className="tabs">
            {statuses.map((s) => (
              <button
                key={s}
                type="button"
                className={`tab ${status === s ? 'active' : ''}`}
                onClick={() => setStatus(s)}
              >
                {s}
              </button>
            ))}
          </div>

          {error && <p className="error">{error}</p>}
          {loading ? (
            <p className="empty">Loading submissions…</p>
          ) : filtered.length === 0 ? (
            <p className="empty">Nothing here yet.</p>
          ) : (
            <ul className="queue-list">
              {filtered.map((s) => (
                <li key={s.id} className="queue-item">
                  <Link to={`/editor/${s.id}`}>
                    <div className="queue-item-top">
                      <h2>{s.title}</h2>
                      <span className={badgeClass(s.status)}>{s.status}</span>
                    </div>
                    <p className="queue-genre">{s.genre}</p>
                    <p className="queue-author">
                      {s.author_name ?? 'Unknown author'}
                    </p>
                    <p className="queue-tag">
                      {s.hanover_student ? 'Hanover student' : 'Non-Hanover'}
                    </p>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </div>
  )
}

export default EditorDashboardPage
