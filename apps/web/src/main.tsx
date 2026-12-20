/// <reference types="vite/client" />
import {reportFailure} from './diagnostics'
import { StrictMode, Suspense, lazy, useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { createRoot } from 'react-dom/client'
import {findJobs} from '../../../packages/jobs/job-finder.ts'
import {listCommercialSummaries} from './job-store'
import { prepareJob, prepareJobUpdate, duplicateCandidates } from '../../../packages/jobs/jobs'
import type { JobErrors, JobInput, JobRecord, JobStatus } from '../../../packages/jobs/jobs'
import {isUnacknowledged} from '../../../packages/jobs/sync.ts'
import type {OutboxEntry} from '../../../packages/jobs/sync.ts'
import {summarizeJobSync} from '../../../packages/jobs/sync-dashboard.ts'
import { listJobs, saveJob, readDraft, writeDraft, updateJob, readOutbox } from './job-store'
import {CommercialActions,OpenCommercial,JobChanged} from './commercial-actions'
import {JobActivity} from './job-activity'
import {ConflictReview} from './conflict-review'
import { Settings } from './settings'
import { RoofMeasurement } from './roof-measurement'

import { AppAccess } from './app-access'
import { UnfinishedWorkspace, useUnfinishedInput } from './unfinished-input'
import type { ConnectedControls } from './app-access'
import { useConnection } from './offline'
import './styles.css'

const GuidedDemo=lazy(()=>import('./guided-demo'))
const MapsWorkspace=lazy(()=>import('./maps-workspace').then(module=>({default:module.MapsWorkspace})))

const emptyInput: JobInput = { customerName: '', address: '', notes: '' }

const statuses: JobStatus[] = ['draft', 'active', 'completed', 'archived']
const statusLabel = (status: JobStatus) => status[0]!.toUpperCase() + status.slice(1)

type Screen = { name: 'dashboard' | 'jobs' | 'maps' | 'settings' | 'new' | 'practice' } | { name: 'detail'; record: JobRecord; capture?: 'image'|'manual'; sampleLocationId?:string; commercial?:boolean|{kind:'quote'|'invoice';reference:string} }
type Records = { state: 'loading' | 'error' } | { state: 'ready'; rows: JobRecord[] }

function App({connected}:{connected?:ConnectedControls}) {
  const [settingsDirty, setSettingsDirty] = useState(false)
  const [measurementDirty,setMeasurementDirty]=useState(false)
  const [mapJobId,setMapJobId]=useState<string|null>(null)
  const [mapLocationDirty,setMapLocationDirty]=useState(false)
  const [mapRoofDirty,setMapRoofDirty]=useState(false)
  const mapDirty=mapLocationDirty||mapRoofDirty
  const connection = useConnection()
  const [draft, setDraft] = useState<JobInput | null>(null)
  const [screen, setScreen] = useState<Screen>({ name: 'dashboard' })
  const [records, setRecords] = useState<Records>({ state: 'loading' })
  const [query, setQuery] = useState('')
  const [showArchived, setShowArchived] = useState(false)
  const [statusFilter, setStatusFilter] = useState<JobStatus | 'all'>('all')
  const [loadAttempt, retryLoad] = useState(0)
  const [from,setFrom]=useState('')
  const [until,setUntil]=useState('')
  const [summaries,setSummaries]=useState<Awaited<ReturnType<typeof listCommercialSummaries>>>(new Map())
  const [lookup,setLookup]=useState<'loading'|'error'|'ready'>('loading')
  useEffect(()=>{
    if(screen.name!=='dashboard'&&screen.name!=='jobs')return
    let active=true
    setLookup('loading')
    listCommercialSummaries().then(result=>{
      if(active){setSummaries(result);setLookup('ready')}
    },()=>{if(active){setSummaries(new Map());setLookup('error')}})
    return ()=>{active=false}
  },[screen.name,connected?.syncVersion,loadAttempt])
  const [sort, setSort] = useState<'newest' | 'oldest' | 'address'>('newest')
  const [pendingEntries,setPendingEntries]=useState<OutboxEntry[]|null>(null)
  const pendingCount=pendingEntries?.length??null
  const conflictCount=pendingEntries?.filter(entry=>entry.state==='conflict'||entry.state==='failed').length??0
  const jobPending=summarizeJobSync(pendingEntries??[])
  useEffect(() => {
    let active=true
    readOutbox().then(snapshot=>{if(active)setPendingEntries(snapshot.entries.filter(isUnacknowledged))},()=>{if(active)setPendingEntries(null)})
    return ()=>{active=false}
  },[records,connected?.syncVersion])
  const heading = useRef<HTMLHeadingElement>(null)
  const restoreFocus = useRef(false)

  useEffect(() => {
    let active = true
    Promise.all([listJobs(), readDraft()]).then(
      ([rows, savedDraft]) => { if (active) { setDraft(savedDraft); setRecords({ state: 'ready', rows }) } },
      () => { if (active) setRecords({ state: 'error' }) },
    )
    return () => { active = false }
  }, [loadAttempt, connected?.syncVersion])

  useEffect(() => {
    if (restoreFocus.current) heading.current?.focus()
    restoreFocus.current = true
  }, [screen.name])

  const updateBlocked = (screen.name!=='jobs' && (screen.name!=='dashboard'||conflictCount>0)) || settingsDirty || measurementDirty || mapDirty || !!connected?.busy
  function confirmUpdateExit(){
    return !connection.updateReady || window.confirm(screen.name==='detail'
      ? 'Save any other changes you want to keep first. Inputs marked as kept in this browser can be restored. Other unsaved changes will be lost. Leave this workspace?'
      : 'Save any changes you want to keep first. Discard any remaining unsaved edits and leave this workspace?')
  }

  function confirmMapExit(){
    if(!mapDirty)return true
    if(mapLocationDirty&&mapRoofDirty)return window.confirm('Discard unconfirmed property location and leave the roof editor? Only manual roof inputs marked as kept in this browser can be restored.')
    return window.confirm(mapLocationDirty?'Discard unconfirmed property location?':'Leave Maps? Only manual roof inputs marked as kept in this browser can be restored.')
  }

  function navigate(name: 'dashboard' | 'jobs' | 'maps' | 'settings') {
    if (name === screen.name) return
    if ((screen.name==='maps'||screen.name==='settings')&&connection.updateReady&&!confirmUpdateExit())return
    if (!connection.updateReady && screen.name === 'maps' && !confirmMapExit()) return
    if (!connection.updateReady && screen.name === 'settings' && settingsDirty && !window.confirm('Discard unsaved settings changes?')) return
    setSettingsDirty(false)
    setScreen({ name })
  }

  function returnToJobs() {
    if(screen.name==='detail'&&!confirmUpdateExit())return
    if(!connection.updateReady&&measurementDirty&&!window.confirm('Leave this roof? Manual inputs marked as kept in this browser can be restored. Other unsaved edits will be lost.'))return
    setScreen({ name: 'jobs' })
  }

  function jobSaved(record: JobRecord, created = true) {
    if (created) setDraft(null)
    setRecords((previous) => ({
      state: 'ready',
      rows: [record, ...(previous.state === 'ready' ? previous.rows.filter(row => row.job.id !== record.job.id) : [])],
    }))
    setScreen({ name: 'detail', record })
  }

  const rows = records.state === 'ready'
    ? [...records.rows].sort((left, right) => right.job.createdAt.localeCompare(left.job.createdAt))
    : []
  const visible=rows.filter(row=>row.job.status!=='archived')
  function documentLinks(record:JobRecord){
    const refs=summaries.get(record.job.id),term=query.trim().toLowerCase()
    if(!term||!refs||lookup!=='ready')return null
    const matches=(value:string)=>value.toLowerCase().includes(term)
    const links=refs.quotes.filter(matches).map(reference=>({kind:'quote' as const,reference}))
    return <>{refs.invoice&&matches(refs.invoice)&&<button type="button" onClick={()=>setScreen({name:'detail',record,commercial:{kind:'invoice',reference:refs.invoice!}})}>Open invoice {refs.invoice}</button>}
      {links.map(link=><button type="button" key={link.reference} style={{overflowWrap:'anywhere'}} onClick={()=>setScreen({name:'detail',record,commercial:link})}>Open quote {link.reference}</button>)}</>
  }
  const suggestions=screen.name==='dashboard'&&query.trim()?findJobs(visible,summaries,query).slice(0,5):[]
  const filtered=rows.filter(({job})=>{
    if(!showArchived&&job.status==='archived'||statusFilter!=='all'&&job.status!==statusFilter)return false
    if(!from&&!until)return true
    const date=new Date(job.createdAt)
    const day=[date.getFullYear(),String(date.getMonth()+1).padStart(2,'0'),String(date.getDate()).padStart(2,'0')].join('-')
    return (!from||day>=from)&&(!until||day<=until)
  }).sort((a,b) => sort === 'address' ? a.property.address.localeCompare(b.property.address) : sort === 'oldest' ? a.job.createdAt.localeCompare(b.job.createdAt) : b.job.createdAt.localeCompare(a.job.createdAt))
  const matches=findJobs(filtered,summaries,query)
  function resetDates(){setFrom('');setUntil('')}


  return (
    <>
      <header className={screen.name==='maps'?'topbar map-header':'topbar'}>
        <div className="topbar-inner">
          <div className="header-brand"><img className="brand-logo" src={`${import.meta.env.BASE_URL}assets/sheet-set-logo.webp`} alt="Sheet Set" width={165} height={80} /></div>
          {(screen.name === 'dashboard' || screen.name === 'jobs' || screen.name === 'maps' || screen.name === 'settings') && <nav aria-label="Main navigation" inert={connection.restarting}>
            <button type="button" aria-current={screen.name === 'dashboard' ? 'page' : undefined} onClick={() => navigate('dashboard')}>Dashboard</button>
            <button type="button" aria-current={screen.name === 'jobs' ? 'page' : undefined} onClick={() => navigate('jobs')}>Jobs</button>
            <button type="button" aria-current={screen.name === 'maps' ? 'page' : undefined} onClick={() => navigate('maps')}>Maps</button>
            <button type="button" aria-current={screen.name === 'settings' ? 'page' : undefined} onClick={() => navigate('settings')}>Settings</button>
          </nav>}
          <div className="header-status">
            <div className="connection" role="status"><span className={connection.online?'connection-indicator online':'connection-indicator offline'}>{connection.reachability==='checking'?'Checking connection…':connection.online?'Online':'Offline'}</span><span>{connection.shell}</span></div>
            {(connection.updateReady||connection.restarting||connection.updateMessage)&&<section className="header-sync app-update" aria-label="Application update">
              <p role="status">{connection.restarting?'Restarting to update…':connection.updateReady?'Update ready':'Update not confirmed'}</p>
              {updateBlocked&&<p>Save or deliberately discard edits, then return to Jobs to restart.</p>}
              <button type="button" disabled={updateBlocked||connection.restarting||!connection.updateReady} onClick={connection.restart}>Restart to update</button>
              {connection.updateMessage&&<p role="alert">{connection.updateMessage}</p>}
              {connected&&<p>After restarting, reconnect and sign in. Saved jobs and pending changes stay on this device.</p>}
            </section>}
            {connected&&<section inert={connection.restarting} className="header-sync" aria-label="Server connection">
              <p className="operator-state">Verified operator</p>
              <div className="header-actions"><button disabled={connected.busy||!connection.online||settingsDirty||measurementDirty||mapDirty} onClick={connected.sync}>Sync jobs</button><button disabled={connected.busy||settingsDirty||measurementDirty||mapDirty} onClick={connected.signOut}>Sign out</button></div>
              {connected.message&&<p role="status" className="header-sync-message" tabIndex={0}>{connected.message}</p>}
            </section>}
          </div>
        </div>
      </header>
      <main inert={connection.restarting} className={screen.name==='maps'?'map-screen':undefined}>
        {(screen.name==='jobs'||screen.name==='dashboard')&&lookup==='error'&&<p role="alert">Quote and invoice lookup unavailable. <button onClick={()=>retryLoad(n=>n+1)}>Retry lookup</button></p>}
        {screen.name === 'maps' && <><h1 className="map-heading" ref={heading} tabIndex={-1}>Maps</h1><Suspense fallback={<p role="status">Loading Maps…</p>}><MapsWorkspace key={connected?.syncVersion??0} rows={rows} initialJobId={mapJobId} online={connection.online} allowMapSample={!connected} onLocationDirty={setMapLocationDirty} onRoofDirty={setMapRoofDirty} runRoofAi={connected?.runRoofAi} onOpenJob={record=>{if(!confirmMapExit())return;setScreen({name:'detail',record})}} onNewJob={()=>setScreen({name:'new'})}/></Suspense></>}
        {screen.name === 'settings' && <><h1 className="section-title" ref={heading} tabIndex={-1}>Settings</h1><fieldset disabled={connected?.busy}><Settings key={connected?.syncVersion??0} connected={!!connected} onDirty={setSettingsDirty} /></fieldset></>}
        {screen.name === 'practice'&&!connected&&<Suspense fallback={<p role="status">Loading fictional practice…</p>}><GuidedDemo onExit={()=>setScreen({name:'dashboard'})}/></Suspense>}
        {screen.name === 'dashboard' && <>
          <div className="page-heading"><h1 ref={heading} tabIndex={-1}>Dashboard</h1><button className="primary" disabled={records.state !== 'ready'} onClick={() => setScreen({ name: 'new' })}>{draft ? 'Resume draft' : 'New job'}</button></div>
          {!connected&&<p><button type="button" onClick={()=>setScreen({name:'practice'})}>Try a fictional job</button></p>}
          <form className="panel search" onSubmit={event => {event.preventDefault(); setStatusFilter('all'); setShowArchived(false);resetDates(); setScreen({name:'jobs'})}}><label htmlFor="dashboard-search">Find a job</label><input id="dashboard-search" type="search" value={query} placeholder="Name, address, job, quote or invoice" onChange={e => setQuery(e.target.value)} /><button type="submit" disabled={records.state !== 'ready'}>Search jobs</button>{query.trim() && records.state === 'ready' && <ul className="job-list">{suggestions.map(({record,reason}) => <li key={record.job.id}><button type="button" className="job-row" onClick={() => setScreen({name:'detail',record})}>{record.property.address}<span className="customer">{record.customer.name}</span><span className="customer">{reason}</span></button>{documentLinks(record)}</li>)}</ul>}
          {query.trim()&&lookup==='ready'&&records.state==='ready'&&!suggestions.length&&<p role="status">No matching unarchived jobs. Check Jobs for archived records.</p>}</form>
          {records.state === 'loading' && <p role="status">Loading jobs…</p>}
          {records.state === 'error' && <div className="panel empty"><p role="alert">Jobs could not be loaded.</p><button onClick={() => { setRecords({state:'loading'}); retryLoad(n => n + 1) }}>Try again</button></div>}
          {records.state === 'ready' && <>
            <p className="storage-status">{connected ? 'Connected workspace · Job records sync' : 'Device records only · Server sync not connected'}{pendingCount !== null && <> · {pendingCount} pending changes</>}{conflictCount>0 && <> · {conflictCount} require review</>}</p>
            {connected&&<ConflictReview workspace={connected.workspace} version={connected.syncVersion+loadAttempt} busy={connected.busy} online={connection.online} rows={rows} outbox={pendingEntries??[]} onSync={connected.sync} onOpen={record=>setScreen({name:'detail',record})} onResolved={()=>retryLoad(n=>n+1)}/>}
            <div className="metric-grid">{statuses.filter(status => status !== 'archived').map(status => <button key={status} className="panel metric" onClick={() => {setQuery('');setStatusFilter(status);setShowArchived(false);resetDates();setScreen({name:'jobs'})}}><span>{statusLabel(status)} jobs</span><strong>{rows.filter(row => row.job.status === status).length}</strong></button>)}</div>
            {lookup==='ready'&&<CommercialActions rows={visible} summaries={summaries} onOpen={record=>setScreen({name:'detail',record,commercial:true})}/>}
            <section className="panel"><h2 className="panel-title">Recent jobs</h2>{rows.filter(row => row.job.status !== 'archived').length === 0 ? <p className="empty">No jobs yet</p> : <ul className="job-list">{rows.filter(row => row.job.status !== 'archived').slice(0,5).map(record => <li key={record.job.id}><button className="job-row" onClick={() => setScreen({name:'detail',record})}><span><strong>{record.property.address}</strong><span className="customer">{record.customer.name}</span></span><span className="status">{statusLabel(record.job.status)}</span></button></li>)}</ul>}</section>
          </>}
        </>}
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
                    placeholder="Name, address, job, quote or invoice"
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                  />
                </div>
                <div className="filters"><label>Status <select aria-label="Status" value={statusFilter} onChange={e => {const value = e.target.value as JobStatus | 'all'; setStatusFilter(value); if(value === 'archived') setShowArchived(true)}}><option value="all">All statuses</option>{statuses.map(status => <option key={status} value={status}>{statusLabel(status)}</option>)}</select></label><label>Sort <select aria-label="Sort" value={sort} onChange={e => setSort(e.target.value as typeof sort)}><option value="newest">Newest</option><option value="oldest">Oldest</option><option value="address">Address</option></select></label></div>
                <details className="date-filter"><summary>Created date{(from||until)&&' · Filtered'}</summary>
                  <div className="filters">
                    <label>Created from<input type="date" value={from} onChange={e=>setFrom(e.target.value)}/></label>
                    <label>Created through<input type="date" value={until} onChange={e=>setUntil(e.target.value)}/></label>
                  </div>
                  {from&&until&&from>until&&<p role="alert">Choose an end date on or after the start date.</p>}
                  <button onClick={resetDates}>Clear dates</button>
                </details>
                <label><input type="checkbox" checked={showArchived} onChange={event => {setShowArchived(event.target.checked); if(!event.target.checked && statusFilter === 'archived') setStatusFilter('all')}} /> Include archived jobs</label>
                {rows.length === 0 ? (
                  <p className="empty" role="status">No jobs yet</p>
                ) : matches.length === 0 ? (
                  <p className="empty" role="status">No matching jobs</p>
                ) : (
                  <ul className="job-list">
                    {matches.map(({record,reason}) => (
                      <li key={record.job.id}>
                        <button className="job-row" type="button"
                          onClick={() => setScreen({ name: 'detail', record })}
                        >
                          <span>
                            <strong>{record.property.address}</strong>
                            <span className="customer">{record.customer.name}</span>
                            {reason&&<span className="customer">Matched {reason}</span>}
                          </span>
                          <span className="status">{statusLabel(record.job.status)}</span>
                        </button>
                        {documentLinks(record)}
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
            <JobForm initialInput={draft ?? emptyInput} rows={rows} onDraft={setDraft} onSaved={jobSaved} onCancel={returnToJobs} />
          </>
        )}
        {screen.name === 'detail' && (
          <>
            <div className="page-heading">
              <h1 ref={heading} tabIndex={-1}>{screen.record.property.address}</h1>
              <span className="status">{statusLabel(screen.record.job.status)}</span>
            </div>
            <div className="panel detail">
              <p className="storage-status">Saved on this device</p>
              <p>{!connected?'Device-only job. No server sync in this workspace.':pendingCount===null?'Sync status unavailable.':!jobPending.has(screen.record.job.id)?'Local job changes acknowledged':jobPending.get(screen.record.job.id)!.conflict||jobPending.get(screen.record.job.id)!.failed?'This job needs sync review. Open the Dashboard for next steps.':jobPending.get(screen.record.job.id)!.retry?'Changes retained. Retry sync when online.':'Pending server sync'}</p>
              <dl>
                <div><dt>Job ID</dt><dd style={{overflowWrap:'anywhere'}}>{screen.record.job.id}</dd></div>
                <div><dt>Customer name</dt><dd>{screen.record.customer.name}</dd></div>
                {screen.record.job.notes && (
                  <div><dt>Notes</dt><dd className="notes">{screen.record.job.notes}</dd></div>
                )}
              </dl>
            </div>
            <div className="panel detail"><button onClick={()=>{if(!confirmUpdateExit()||(!connection.updateReady&&measurementDirty&&!window.confirm('Leave this roof? Manual inputs marked as kept in this browser can be restored. Other unsaved edits will be lost.')))return;setMapJobId(screen.record.job.id);setScreen({name:'maps'})}}>Locate property on map</button></div>
            <JobChanged.Provider value={record=>jobSaved(record,false)}><OpenCommercial.Provider value={screen.commercial??false}><RoofMeasurement key={screen.record.job.id} jobId={screen.record.job.id} onDirty={setMeasurementDirty} capture={screen.capture} sampleLocationId={screen.sampleLocationId} online={connection.online} runRoofAi={connected?.runRoofAi} /></OpenCommercial.Provider></JobChanged.Provider>
            <JobEditor key={screen.record.job.id + ':' + (screen.record.job.revision ?? 0)} record={screen.record} rows={rows} onSaved={record => jobSaved(record, false)} />
            <JobActivity key={'timeline:'+screen.record.job.id+":"+(screen.record.job.revision??0)} record={screen.record}/>
          </>
        )}
      </main>
    </>
  )
}

function JobForm({ initialInput, rows, onDraft, onSaved, onCancel }: {
  initialInput: JobInput
  rows: JobRecord[]
  onDraft: (input: JobInput | null) => void
  onSaved: (record: JobRecord) => void
  onCancel: () => void
}) {
  const [input, setInput] = useState(initialInput)
  const [errors, setErrors] = useState<JobErrors>({})
  const [saveError, setSaveError] = useState(false)
  const [busy, setBusy] = useState(false)
  const [duplicateReviewed, setDuplicateReviewed] = useState(false)
  const candidates = duplicateCandidates(rows, input)
  const [draftError, setDraftError] = useState(false)
  const pending = useRef<Promise<void>>(Promise.resolve())
  const [draftPending, setDraftPending] = useState(false)
  const draftGeneration = useRef(0)
  const saving = useRef(false)
  const customerField = useRef<HTMLInputElement>(null)
  const addressField = useRef<HTMLInputElement>(null)

  function changeInput(next: JobInput) {
    setInput(next)
    setDuplicateReviewed(false)
    onDraft(next)
    const generation = ++draftGeneration.current
    setDraftPending(true)
    pending.current = pending.current.catch(() => {}).then(() => writeDraft(next))
    pending.current.then(
      () => { if (generation === draftGeneration.current) { setDraftError(false); setDraftPending(false) } },
      () => { if (generation === draftGeneration.current) { setDraftError(true); setDraftPending(false) } },
    )
  }

  async function cancel(discard = false) {
    if (saving.current) return
    saving.current = true
    setBusy(true)
    try {
      await pending.current.catch(() => {})
      const retained = !discard && Object.values(input).some(value => value.trim()) ? input : null
      await writeDraft(retained)
      onDraft(retained)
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

    if (candidates.length && !duplicateReviewed) return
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
        {candidates.length > 0 && <div role="status">
          <p>Existing jobs at this address:</p>
          <ul>{candidates.map(row => <li key={row.job.id}>{row.customer.name} — {row.property.address}</li>)}</ul>
          <label><input type="checkbox" checked={duplicateReviewed} onChange={event => setDuplicateReviewed(event.target.checked)} /> Create a separate job anyway</label>
        </div>}
        <p role="status">{draftPending ? 'Saving draft…' : draftError ? 'Draft not saved' : Object.values(input).some(value => value.trim()) ? 'Draft saved on this device' : 'No unfinished draft'}</p>
        {draftError && <p role="alert" className="error">Draft could not be saved on this device. Keep this page open and retry.</p>}
        {saveError && <p className="error" role="alert">Couldn’t save on this device. Try again.</p>}
        <div className="actions">
          <button type="button" onClick={() => void cancel()}>Cancel</button>
          <button type="button" onClick={() => { if (window.confirm('Discard this unfinished draft?')) void cancel(true) }}>Discard draft</button>
          <button className="primary" type="submit" disabled={candidates.length > 0 && !duplicateReviewed}>{busy ? 'Saving…' : 'Save job'}</button>
        </div>
      </fieldset>
    </form>
  )
}

function JobEditor({ record, rows, onSaved }: { record: JobRecord; rows: JobRecord[]; onSaved: (record: JobRecord) => void }) {
  const notesDraft=useUnfinishedInput(record.job.id,'job-notes',record.job.notes,12000)
  const [input, setInput] = useState<JobInput>({ customerName: record.customer.name, address: record.property.address, notes: notesDraft.text })
  const [status, setStatus] = useState(record.job.status)
  const [fields,setFields]=useState<JobErrors>({})
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [reviewed, setReviewed] = useState(false)
  const saving = useRef(false)
  const candidates = duplicateCandidates(rows.filter(row => row.job.id !== record.job.id), input)
  const addressChanged = input.address.trim() !== record.property.address
  const needsReview = addressChanged && candidates.length > 0
  function change(next: JobInput) { setInput(next); setReviewed(false) }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (saving.current || (needsReview && !reviewed)) return
    const result = prepareJobUpdate(record, input, status, crypto.randomUUID(), new Date().toISOString())
    if (!result.ok) {
      setFields(result.errors)
      setError('')
      document.getElementById(result.errors.customerName?'edit-customer':'edit-address')?.focus()
      return
    }
    setFields({})
    saving.current = true
    setBusy(true)
    setError('')
    try {
      await updateJob(result.mutation)
      notesDraft.clear()
      onSaved(result.mutation)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not update job.')
    } finally {
      saving.current = false
      setBusy(false)
    }
  }
  return <section className="panel detail">
    <h2>Edit job</h2>
    <form noValidate onSubmit={submit}>
      <fieldset disabled={busy}>
        <div className="field"><label htmlFor="edit-customer">Edit customer name</label><input id="edit-customer" required value={input.customerName}
          aria-invalid={Boolean(fields.customerName)} aria-describedby={fields.customerName?'edit-customer-error':undefined}
          onChange={e => {setFields({...fields,customerName:undefined});change({...input, customerName:e.target.value})}} />
          {fields.customerName&&<p className="error" id="edit-customer-error" role="alert">{fields.customerName}</p>}</div>
        <div className="field"><label htmlFor="edit-address">Edit property address</label><input id="edit-address" required value={input.address}
          aria-invalid={Boolean(fields.address)} aria-describedby={fields.address?'edit-address-error':undefined}
          onChange={e => {setFields({...fields,address:undefined});change({...input, address:e.target.value})}} />
          {fields.address&&<p className="error" id="edit-address-error" role="alert">{fields.address}</p>}</div>
        <div className="field"><label htmlFor="edit-notes">Edit notes</label><textarea id="edit-notes" value={input.notes} onChange={e => {notesDraft.change(e.target.value);change({...input, notes:e.target.value})}} />
          {notesDraft.pending&&<><p role="status">{notesDraft.recovered?'Recovered unsaved job notes. Review before saving.':'Unfinished job notes kept in this browser only.'}</p><button type="button" onClick={()=>{notesDraft.discard();change({...input,notes:record.job.notes})}}>Discard unfinished job notes</button></>}
          {notesDraft.unavailable&&<p role="status">Browser recovery unavailable for these notes. Save before closing.</p>}</div>
        <div className="field"><label htmlFor="edit-status">Job status</label><select id="edit-status" value={status} onChange={e => setStatus(e.target.value as JobStatus)}>{statuses.map(value => <option key={value} value={value}>{statusLabel(value)}</option>)}</select></div>
        {needsReview && <div><p>Other jobs at this address:</p><ul>{candidates.map(row => <li key={row.job.id}>{row.customer.name} — {row.property.address}</li>)}</ul><label><input type="checkbox" checked={reviewed} onChange={e => setReviewed(e.target.checked)} /> Keep these jobs separate</label></div>}
        {error && <p role="alert">{error}</p>}
        <button className="primary" disabled={needsReview && !reviewed} type="submit">Save changes</button>
      </fieldset>
    </form>
    <h2>Activity history</h2>
    <ul><li>Created — {new Date(record.job.createdAt).toLocaleString('en-AU')}</li>{(record.job.activity ?? []).map(event => <li key={event.id}>{event.kind === 'edited' ? 'Edited' : `Status: ${event.from} → ${event.to}`} — {new Date(event.at).toLocaleString('en-AU')}</li>)}</ul>
  </section>
}

window.addEventListener('error',()=>reportFailure('application'))
window.addEventListener('unhandledrejection',()=>reportFailure('application'))
createRoot(document.getElementById('root')!).render(<StrictMode><AppAccess render={connected=><UnfinishedWorkspace.Provider value={connected?.workspace??null}><App connected={connected}/></UnfinishedWorkspace.Provider>} /></StrictMode>)
