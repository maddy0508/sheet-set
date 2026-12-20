import {focusJobInput,type QuoteRepair} from './quote-repair'
import {ProfitReview} from './profit-review'
import {PdfArchive} from './pdf-archive'
import {JobChanged,OpenCommercial} from './commercial-actions'
import {useContext,useEffect,useRef,useState} from 'react'
import {invoiceBalance,overdue} from '../../../packages/jobs/commercial.ts'
import type {CommercialState,CommercialCommand,QuoteSnapshot} from '../../../packages/jobs/commercial.ts'
import type {EstimateRevision} from '../../../packages/jobs/estimate.ts'
import {parseRate} from '../../../packages/jobs/estimate.ts'
import {DraftDocumentPreview} from './draft-document-preview'
import {readCommercial,updateCommercial} from './job-store'
import {useUnfinishedInput} from './unfinished-input'
import {QuoteRevisionComparison} from './quote-revision-comparison'
const money=(c:number)=>new Intl.NumberFormat('en-AU',{style:'currency',currency:'AUD'}).format(c/100)
function Snapshot({quote}:{quote:QuoteSnapshot}){
 return <section className="panel detail"><h4>{quote.issueDate?'External quote':'Quote draft'} revision {quote.revision}</h4><p style={{overflowWrap:"anywhere"}}>Quote ID {quote.id}</p><p>{quote.business.businessName} · {quote.customerName} · {quote.address}</p><p style={{whiteSpace:'pre-wrap',overflowWrap:'anywhere'}}>{quote.scope}</p><p>Estimate revision {quote.estimate.revision} · {quote.estimate.profile.name} rev {quote.estimate.profile.revision}</p><p style={{overflowWrap:"anywhere"}}>Takeoff {quote.estimate.takeoffId} · measurement {quote.estimate.measurementId}</p><dl>{quote.estimate.lines.map((l,i)=><div key={i}><dt>{l.description} · {l.unit==='m'?(l.quantityMm!/1000).toFixed(3):l.quantity} {l.unit} × {money(l.unitRateCents)}</dt><dd>{money(l.amountCents)}</dd></div>)}<div><dt>Subtotal</dt><dd>{money(quote.estimate.subtotalCents)}</dd></div><div><dt>Tax</dt><dd>{money(quote.estimate.taxCents)}</dd></div><div><dt>Total</dt><dd>{money(quote.estimate.totalCents)}</dd></div></dl><ul>{quote.estimate.warnings.map(w=><li key={w}>{w}</li>)}</ul></section>
}
export function CommercialWorkspace({jobId,estimate,blocked,repair}:{repair?:QuoteRepair;jobId:string;estimate?:EstimateRevision;blocked:boolean}){
 const scopeDraft=useUnfinishedInput(jobId,'quote-scope','',4000)
 const scope=scopeDraft.text
 const [state,setState]=useState<CommercialState|null>(null),[reviewed,setReviewed]=useState(false),[acceptance,setAcceptance]=useState(''),[invoiceNumber,setInvoiceNumber]=useState(''),[amount,setAmount]=useState(''),[reference,setReference]=useState(''),[received,setReceived]=useState(''),[message,setMessage]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false)
 const onJob=useContext(JobChanged)
 const openOnEntry=useContext(OpenCommercial)
 const target=typeof openOnEntry==='object'?openOnEntry:undefined
 const focusQuote=target?.kind==='quote'?state?.quotes.find(q=>q.id===target.reference||q.number===target.reference):undefined
 const panel=useRef<HTMLDetailsElement>(null)
 const running=useRef(false)
 useEffect(()=>{
  if(!openOnEntry||!panel.current)return
  for(let el:HTMLElement|null=panel.current;el;el=el.parentElement){
   if(el instanceof HTMLDetailsElement)el.open=true
  }
  const section=target?.kind==='invoice'?panel.current.querySelector<HTMLElement>('[data-invoice]'):
    focusQuote?document.getElementById('saved-quote-'+focusQuote.id):null
  const destination=section??panel.current.querySelector('summary')
  destination?.focus()
  destination?.scrollIntoView({block:'start'})
 },[openOnEntry,!!state,focusQuote?.id])
 useEffect(()=>{let active=true;readCommercial(jobId).then(s=>{if(active)setState(s)},()=>{if(active)setError('Commercial records could not be loaded.')});return()=>{active=false}},[jobId])
 useEffect(()=>setReviewed(false),[estimate?.id])
 const [due,setDue]=useState(''),[issuedDate,setIssuedDate]=useState('')
 const [quoteNumber,setQuoteNumber]=useState('')
 const [reason,setReason]=useState('')
 const latest=state?.quotes.at(-1)
 const balance=state?invoiceBalance(state):null
 async function run(command:CommercialCommand,success:string){
  if(!state||running.current)return false
  running.current=true;setBusy(true);setError('');setMessage('')
  try{const next=await updateCommercial(jobId,state.revision,command,onJob);setState(next);setReason('');setMessage(success);if(command.type==='quote'){scopeDraft.clear();setReviewed(false);setQuoteNumber('');setIssuedDate('')};if(command.type==='payment'){setAmount('');setReference('');setReceived('')}return true}catch(e){setError(e instanceof Error?e.message:'Could not save commercial record.');return false}finally{running.current=false;setBusy(false)}
 }
 function pay(){
  try{const cents=parseRate(amount);if(cents===null)throw Error('Enter payment amount.');void run({type:'payment',amountCents:cents,reference,receivedDate:received},'Payment recorded')}catch(e){setError(e instanceof Error?e.message:'Invalid payment.')}
 }
 return <details ref={panel} id="job-stage-commercial" className="draft-takeoff"><summary>Quotes, invoices & payments</summary><p>Internal records only. Quote and invoice snapshots retain the agreed amounts and identity. This does not send documents, issue tax invoices or move money. One accepted quote and one invoice per job; variations and credits are not yet supported.</p>
 {!state?<p>Loading commercial records…</p>:<fieldset disabled={busy}>
 {!state.acceptance&&<><h3>New quote revision</h3><p>Leave the issue date blank to save a draft. Only enter a date to record a quote already issued externally.</p><label>External quote issue date (optional)<input type="date" value={issuedDate} onChange={e=>setIssuedDate(e.target.value)}/></label><label>Quote number (optional)<input maxLength={100} value={quoteNumber} onChange={e=>setQuoteNumber(e.target.value)}/></label><p>{estimate?'Source estimate revision '+estimate.revision+' · '+money(estimate.totalCents):'Save an estimate first.'}</p><div className="field"><label htmlFor="quote-scope">Reviewed quote scope</label><textarea id="quote-scope" value={scope} onChange={e=>{scopeDraft.change(e.target.value);setReviewed(false)}} maxLength={4000}/>
 {scopeDraft.pending&&<><p role="status">{scopeDraft.recovered?'Recovered unsaved quote scope. Review before saving.':'Unfinished quote scope kept in this browser only.'}</p><button type="button" onClick={()=>{scopeDraft.discard();setReviewed(false)}}>Discard unfinished quote scope</button></>}
 {scopeDraft.unavailable&&<p role="status">Browser recovery unavailable for this scope. Save before closing.</p>}</div>{latest&&<QuoteRevisionComparison previous={latest} current={estimate} scope={scope} blocked={blocked}/>}<label className="check-field"><input type="checkbox" checked={reviewed} onChange={e=>setReviewed(e.target.checked)}/> I have reviewed the geometry, rates, exclusions and scope for this draft.</label><button type="button" disabled={!estimate||blocked||!reviewed||!scope.trim()} onClick={()=>{if(estimate&&(!issuedDate||window.confirm('Record this exact quote as already issued externally?')))void run({type:'quote',issueDate:issuedDate||undefined,number:quoteNumber.trim()||undefined,estimateId:estimate.id,scope,reviewed},issuedDate?'External quote recorded':'Quote draft saved')}}>{issuedDate?'Record external quote':'Save quote draft'}</button>{blocked&&<><p>Save current estimate inputs before creating a new quote.</p>{repair&&<p>{repair.message} <button type="button" onClick={()=>focusJobInput(repair.target)}>{repair.label}</button></p>}</>}</>}
 {latest&&<><h3>Quote history</h3>{state.quotes.map(q=><details key={q.id} open={q.id===(focusQuote??latest).id}><summary id={'saved-quote-'+q.id}>Quote revision {q.revision} · {money(q.estimate.totalCents)}</summary>{q.number&&<p>Quote number {q.number}</p>}<p>{q.issueDate?'External issue recorded · '+q.issueDate:'Draft snapshot'}</p><Snapshot quote={q}/><PdfArchive state={state} quote={q} kind="quote"/><DraftDocumentPreview quote={q} kind="quote"/></details>)}</>}
 {latest&&!state.acceptance&&<><h3>Record customer acceptance</h3><p>Only record acceptance already received from the customer for the latest exact quote revision.</p><div className="field"><label htmlFor="acceptance-reference">Customer acceptance reference</label><input id="acceptance-reference" value={acceptance} onChange={e=>setAcceptance(e.target.value)}/></div><button type="button" disabled={!acceptance.trim()} onClick={()=>{if(window.confirm('Record actual customer acceptance of the latest saved quote revision?'))void run({type:'accept',quoteId:latest.id,reference:acceptance},'Quote acceptance recorded')}}>Record acceptance</button></>}
 {state.acceptance&&latest&&estimate?.id!==latest.estimate.id&&<QuoteRevisionComparison previous={latest} current={estimate} scope={scope} locked/>}
 {state.acceptance&&<p>Accepted quote revision {state.quotes.find(q=>q.id===state.acceptance?.quoteId)?.revision} · {state.acceptance.reference}</p>}
 {state.acceptance&&!state.invoice&&<button type="button" onClick={()=>void run({type:'invoice'},'Invoice draft saved')}>Create invoice draft</button>}
 {state.invoice&&<><h3 id="invoice-record" data-invoice tabIndex={-1}>Invoice record</h3><p>Invoice draft · {money(state.invoice.quote.estimate.totalCents)} · accepted quote rev {state.invoice.quote.revision}</p><DraftDocumentPreview quote={state.invoice.quote} kind="invoice"/>{!state.issued?<><p>The preview is a draft, not an issued invoice. Enter an invoice number only if the matching final invoice has actually been issued outside Sheet Set.</p><label>Invoice due date (optional)<input type="date" value={due} onChange={e=>setDue(e.target.value)}/></label><div className="field"><label htmlFor="issued-number">External invoice number</label><input id="issued-number" value={invoiceNumber} onChange={e=>setInvoiceNumber(e.target.value)}/></div><button type="button" disabled={!invoiceNumber.trim()} onClick={()=>{if(window.confirm('Record that this exact invoice was already issued externally?'))void run({type:'record-issued',number:invoiceNumber,dueDate:due||undefined},'External invoice recorded')}}>Record external invoice</button></>:<><p>Recorded invoice {state.issued.number}</p><p>{state.issued.dueDate?'Due '+state.issued.dueDate+(overdue(state,new Intl.DateTimeFormat('sv-SE',{timeZone:'Australia/Melbourne'}).format(new Date()))?' · Overdue':''):'Due date unset'}</p><PdfArchive state={state} quote={state.invoice.quote} kind="invoice"/><dl><div><dt>Paid</dt><dd>{money(balance!.paidCents)}</dd></div><div><dt>Outstanding</dt><dd>{money(balance!.balanceCents)}</dd></div><div><dt>Payment status</dt><dd>{balance!.status}</dd></div></dl>{balance!.balanceCents>0&&<><p>Record money already received. This does not charge a customer.</p><div className="field"><label htmlFor="payment-amount">Payment received ($)</label><input id="payment-amount" value={amount} onChange={e=>setAmount(e.target.value)} inputMode="decimal"/></div><div className="field"><label htmlFor="payment-reference">Payment reference</label><input id="payment-reference" value={reference} onChange={e=>setReference(e.target.value)}/></div><div className="field"><label htmlFor="payment-date">Received date</label><input type="date" id="payment-date" value={received} onChange={e=>setReceived(e.target.value)}/></div><button type="button" disabled={!amount.trim()||!reference.trim()||!received} onClick={pay}>Record payment</button></>}{state.payments.length>0&&<>
 <h4>Receipt history</h4>
 <p>Reverse an incorrect receipt, then post the replacement with a new reference. No money moves.</p>
 <label>Correction reason<input value={reason} maxLength={240} onChange={e=>setReason(e.target.value)}/></label>
 <ul>{state.payments.map(p=><li key={p.id} style={{overflowWrap:'anywhere'}}>{p.receivedDate} · {p.reference} · {money(p.amountCents)}
 {p.reversalOf?<p>Reverses {state.payments.find(v=>v.id===p.reversalOf)?.reference} · {p.reason} · {p.recordedAt}</p>:
 state.payments.some(v=>v.reversalOf===p.id)?' · Reversed':
 <button type="button" disabled={!reason.trim()} onClick={()=>{if(window.confirm('Reverse '+money(p.amountCents)+' on '+state.issued!.number+' for '+p.reference+'?'))void run({type:'reverse',paymentId:p.id,reason},'Receipt reversed')}}>Reverse receipt {p.reference}</button>}</li>)}</ul></>}</>}</>}
 <ProfitReview key={state.id} state={state} run={run}/>
 </fieldset>}{message&&<p role="status">{message}</p>}{error&&<p role="alert">{error}</p>}</details>
}
