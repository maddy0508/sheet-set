import {Diagnostics} from './diagnostics'
import {BackupSettings} from './backup-settings'
import {InvoiceTemplateSettings} from './invoice-template-settings'
import { MaterialProfiles } from './material-profiles'
import { useEffect, useRef, useState } from 'react'
import { readBusinessSettings, saveBusinessSettings, businessFields } from './job-store'
import type { BusinessSettings, BusinessDetails } from './job-store'

const labels: Record<keyof BusinessDetails, string> = {
  businessName: 'Business name', abn: 'ABN', address: 'Business address', email: 'Business email', phone: 'Business phone', paymentDetails: 'Payment details', invoiceTerms: 'Invoice terms'
}
export function Settings({ onDirty,connected=false }: { onDirty: (dirty: boolean) => void;connected?:boolean }) {
  const [saved, setSaved] = useState<BusinessSettings | null>(null)
  const [details, setDetails] = useState<BusinessDetails | null>(null)
  const [loadError, setLoadError] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const saving = useRef(false)
  const [profileDirty,setProfileDirty]=useState(false)
  const dirty = !!(saved && details && businessFields.some(key => saved.details[key] !== details[key]))
  useEffect(() => {
    let active = true
    readBusinessSettings().then(value => {
      if (active) { setSaved(value); setDetails(value.details); setLoadError(false) }
    }, () => { if (active) setLoadError(true) })
    return () => { active = false }
  }, [attempt])
  useEffect(() => { onDirty(dirty || busy || profileDirty); return () => onDirty(false) }, [dirty, busy, profileDirty, onDirty])
  useEffect(() => {
    if (!dirty && !busy && !profileDirty) return
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = '' }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty, busy, profileDirty])
  if (loadError) return <section className="panel detail"><p role="alert">Settings could not be loaded.</p><button onClick={() => {setLoadError(false);setAttempt(x => x+1)}}>Retry</button></section>
  if (!saved || !details) return <p role="status">Loading settings…</p>
  async function save(event: React.FormEvent) {
    event.preventDefault()
    if (!saved || !details || saving.current) return
    saving.current = true; setBusy(true); setError(''); setMessage('')
    try {
      const next = await saveBusinessSettings(saved, details)
      setSaved(next); setDetails(next.details); setMessage('Settings saved on this device')
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not save settings.') }
    finally { setBusy(false); saving.current = false }
  }
  return <><section className="panel detail settings-panel">
    <h2>Business details</h2>
    <p className="storage-status">{connected?'Saved locally · Sync jobs to share business details':'Device only · Server sync not connected'}</p>
    <p>Enter the business information to use in future quotes and invoices. Blank values are not verified business details.</p>
    <form onSubmit={save}>
      <fieldset disabled={busy}>
        {businessFields.map(key => <div className="field" key={key}>
          <label htmlFor={'business-' + key}>{labels[key]}</label>
          {key === 'paymentDetails' || key === 'invoiceTerms' || key === 'address'
            ? <textarea id={'business-' + key} value={details[key]} rows={3} onChange={event => {setDetails({...details, [key]: event.target.value});setMessage('')}} />
            : <input id={'business-' + key} value={details[key]} onChange={event => {setDetails({...details, [key]: event.target.value});setMessage('')}} />}
        </div>)}
        <p role="status">{message || (dirty ? 'Unsaved changes' : '')}</p>
        {error && <p role="alert">{error}</p>}
        <div className="actions"><button type="button" disabled={!dirty} onClick={() => {setDetails(saved.details);setMessage('');setError('')}}>Discard changes</button><button className="primary" type="submit" disabled={!dirty}>{busy ? 'Saving…' : 'Save settings'}</button></div>
      </fieldset>
    </form>
  </section><MaterialProfiles connected={connected} onDirty={setProfileDirty}/><InvoiceTemplateSettings connected={connected}/><BackupSettings disabled={dirty||busy||profileDirty}/><Diagnostics/></>
}
