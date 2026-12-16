import { StrictMode, useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { createRoot } from 'react-dom/client'
import { prepareJob, searchJobs } from '../../../packages/jobs/jobs'
import type { JobErrors, JobInput, JobRecord } from '../../../packages/jobs/jobs'
import { listJobs, saveJob, readDraft, writeDraft } from './job-store'
import './styles.css'

const emptyInput: JobInput = { customerName: '', address: '', notes: '' }

type Screen = { name: 'jobs' } | { name: 'new' } | { name: 'detail'; record: JobRecord }
type Records = { state: 'loading' | 'error' } | { state: 'ready'; rows: JobRecord[] }

function App() {
  const [draft, setDraft] = useState<JobInput | null>(null)
  const [screen, setScreen] = useState<Screen>({ name: 'jobs' })
  const [records, setRecords] = useState<Records>({ state: 'loading' })
  const [query, setQuery] = useState('')
  const [loadAttempt, retryLoad] = useState(0)
  const heading = useRef<HTMLHeadingElement>(null)
  const restoreFocus = useRef(false)

  useEffect(() => {
    let active = true
    Promise.all([listJobs(), readDraft()]).then(
      ([rows, savedDraft]) => { if (active) { setDraft(savedDraft); setRecords({ state: 'ready', rows }) } },
      () => { if (active) setRecords({ state: 'error' }) },
    )
    return () => { active = false }
  }, [loadAttempt])

  useEffect(() => {
    if (restoreFocus.current) heading.current?.focus()
    restoreFocus.current = true
  }, [screen.name])

  function returnToJobs() {
    setScreen({ name: 'jobs' })
  }

  function jobSaved(record: JobRecord) {
    setDraft(null)
    setRecords((previous) => ({
      state: 'ready',
      rows: [record, ...(previous.state === 'ready' ? previous.rows : [])],
    }))
    setScreen({ name: 'detail', record })
  }

  const rows = records.state === 'ready'
    ? [...records.rows].sort((left, right) => right.job.createdAt.localeCompare(left.job.createdAt))
    : []
  const matches = searchJobs(rows, query)

  return (
    <>
      <header className="topbar">
        <div className="topbar-inner">
          <span className="wordmark">Sheet Set</span>
        </div>
      </header>
      <main>
        {screen.name === 'detail' && (
          <button className="back" type="button" onClick={returnToJobs}>← Jobs</button>
        )}
        {screen.name === 'jobs' && (
          <>
            <div className="page-heading">
              <h1 ref={heading} tabIndex={-1}>Jobs</h1>
              <button
                className="primary"
                type="button"
                disabled={records.state !== 'ready'}
                onClick={() => setScreen({ name: 'new' })}
              >
                {draft ? 'Resume draft' : 'New job'}
              </button>
            </div>
            {records.state === 'loading' && <p role="status">Loading jobs…</p>}
            {records.state === 'error' && (
              <div className="panel empty">
                <p role="alert">Jobs couldn’t be loaded from this browser.</p>
                <button type="button" onClick={() => {
                  setRecords({ state: 'loading' })
                  retryLoad((attempt) => attempt + 1)
                }}>
                  Try again
                </button>
              </div>
            )}
            {records.state === 'ready' && (
              <div className="panel">
                <div className="search">
                  <label htmlFor="job-search">Search jobs</label>
                  <input
                    id="job-search"
                    type="search"
                    placeholder="Customer name or property address"
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                  />
                </div>
                {rows.length === 0 ? (
                  <p className="empty" role="status">No jobs yet</p>
                ) : matches.length === 0 ? (
                  <p className="empty" role="status">No matching jobs</p>
                ) : (
                  <ul className="job-list">
                    {matches.map((record) => (
                      <li key={record.job.id}>
                        <button className="job-row" type="button"
                          onClick={() => setScreen({ name: 'detail', record })}
                        >
                          <span>
                            <strong>{record.property.address}</strong>
                            <span className="customer">{record.customer.name}</span>
                          </span>
                          <span className="status">Draft</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </>
        )}
        {screen.name === 'new' && (
          <>
            <h1 className="section-title" ref={heading} tabIndex={-1}>New job</h1>
            <JobForm initialInput={draft ?? emptyInput} onDraft={setDraft} onSaved={jobSaved} onCancel={returnToJobs} />
          </>
        )}
        {screen.name === 'detail' && (
          <>
            <div className="page-heading">
              <h1 ref={heading} tabIndex={-1}>{screen.record.property.address}</h1>
              <span className="status">Draft</span>
            </div>
            <div className="panel detail">
              <p className="storage-status">Saved on this device</p>
              <dl>
                <div><dt>Customer name</dt><dd>{screen.record.customer.name}</dd></div>
                {screen.record.job.notes && (
                  <div><dt>Notes</dt><dd className="notes">{screen.record.job.notes}</dd></div>
                )}
              </dl>
            </div>
          </>
        )}
      </main>
    </>
  )
}

function JobForm({ initialInput, onDraft, onSaved, onCancel }: {
  initialInput: JobInput
  onDraft: (input: JobInput | null) => void
  onSaved: (record: JobRecord) => void
  onCancel: () => void
}) {
  const [input, setInput] = useState(initialInput)
  const [errors, setErrors] = useState<JobErrors>({})
  const [saveError, setSaveError] = useState(false)
  const [busy, setBusy] = useState(false)
  const [draftError, setDraftError] = useState(false)
  const pending = useRef<Promise<void>>(Promise.resolve())
  const saving = useRef(false)
  const customerField = useRef<HTMLInputElement>(null)
  const addressField = useRef<HTMLInputElement>(null)

  function changeInput(next: JobInput) {
    setInput(next)
    onDraft(next)
    pending.current = pending.current.catch(() => {}).then(() => writeDraft(next))
    pending.current.then(() => setDraftError(false), () => setDraftError(true))
  }

  async function cancel() {
    if (saving.current) return
    saving.current = true
    setBusy(true)
    try {
      await pending.current.catch(() => {})
      await writeDraft(input)
      onDraft(input)
      onCancel()
    } catch {
      setDraftError(true)
      setBusy(false)
      saving.current = false
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (saving.current) return

    const result = prepareJob(input, {
      jobId: crypto.randomUUID(),
      customerId: crypto.randomUUID(),
      propertyId: crypto.randomUUID(),
      mutationId: crypto.randomUUID(),
      createdAt: new Date().toISOString(),
    })
    if (!result.ok) {
      setErrors(result.errors)
      setSaveError(false)
      if (result.errors.customerName) customerField.current?.focus()
      else addressField.current?.focus()
      return
    }

    saving.current = true
    setBusy(true)
    setErrors({})
    setSaveError(false)
    try {
      await pending.current.catch(() => {})
      await writeDraft(input)
      await saveJob(result.mutation)
    } catch {
      setSaveError(true)
      setBusy(false)
      saving.current = false
      return
    }
    onSaved(result.mutation)
  }

  return (
    <form className="panel job-form" noValidate onSubmit={submit}>
      <fieldset disabled={busy}>
        <div className="field">
          <label htmlFor="customer">Customer name</label>
          <input
            id="customer"
            ref={customerField}
            required
            value={input.customerName}
            aria-invalid={Boolean(errors.customerName)}
            aria-describedby={errors.customerName ? 'customer-error' : undefined}
            onChange={(event) => {
              changeInput({ ...input, customerName: event.target.value })
              setErrors({ ...errors, customerName: undefined })
            }}
          />
          {errors.customerName && <p className="error" id="customer-error" role="alert">{errors.customerName}</p>}
        </div>
        <div className="field">
          <label htmlFor="address">Property address</label>
          <input
            id="address"
            ref={addressField}
            required
            value={input.address}
            aria-invalid={Boolean(errors.address)}
            aria-describedby={errors.address ? 'address-error' : undefined}
            onChange={(event) => {
              changeInput({ ...input, address: event.target.value })
              setErrors({ ...errors, address: undefined })
            }}
          />
          {errors.address && <p className="error" id="address-error" role="alert">{errors.address}</p>}
        </div>
        <div className="field">
          <label htmlFor="notes">Notes <span className="muted">(optional)</span></label>
          <textarea
            id="notes"
            rows={4}
            value={input.notes}
            onChange={(event) => changeInput({ ...input, notes: event.target.value })}
          />
        </div>
        {draftError && <p role="alert" className="error">Draft could not be saved on this device. Keep this page open and retry.</p>}
        {saveError && <p className="error" role="alert">Couldn’t save on this device. Try again.</p>}
        <div className="actions">
          <button type="button" onClick={cancel}>Cancel</button>
          <button className="primary" type="submit">{busy ? 'Saving…' : 'Save job'}</button>
        </div>
      </fieldset>
    </form>
  )
}

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>)
