import {useEffect,useState,useRef} from 'react'
import {readInvoiceTemplate,saveInvoiceTemplate} from './job-store'
import type {InvoiceTemplate} from '../../../packages/jobs/commercial-document.ts'
export function InvoiceTemplateSettings(){
 const [template,setTemplate]=useState<InvoiceTemplate|null>(null),[loaded,setLoaded]=useState(false),[file,setFile]=useState<File|null>(null),[error,setError]=useState(''),[busy,setBusy]=useState(false),[message,setMessage]=useState('')
 const running=useRef(false)
 useEffect(()=>{let active=true;readInvoiceTemplate().then(value=>{if(active){setTemplate(value);setLoaded(true)}},()=>{if(active)setError('Invoice template could not be loaded.')});return()=>{active=false}},[])
 async function save(){if(!file||running.current)return;running.current=true;setBusy(true);setError('');setMessage('');try{const next=await saveInvoiceTemplate(file);setTemplate(next);setFile(null);setMessage('Original invoice template saved')}catch(e){setError(e instanceof Error?e.message:'Could not save template.')}finally{setBusy(false);running.current=false}}
 return <section className="panel detail"><h2>Invoice template</h2><p>Import the supplied original Mitchell’s Metal Roofing background once on this device. The exact file fingerprint is checked. No substitute or redesigned background is accepted.</p><p className="storage-status">{template?'Verified original template saved on this device':loaded?'Original template not installed':'Checking template…'}</p><div className="field"><label htmlFor="invoice-template-file">Original invoice background file</label><input id="invoice-template-file" type="file" accept="image/*,.webp,.jpg" disabled={!loaded||busy} onChange={e=>setFile(e.target.files?.[0]??null)}/></div><button type="button" disabled={!file||!loaded||busy} onClick={()=>void save()}>Save original invoice template</button>{message&&<p role="status">{message}</p>}{error&&<p role="alert">{error}</p>}</section>
}
