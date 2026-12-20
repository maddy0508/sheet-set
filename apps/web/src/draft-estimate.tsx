import {EstimateLineSource} from './estimate-line-source'
import type {QuoteRepair} from './quote-repair'
import {useEffect,useState,useRef} from 'react'
import {buildEstimate,chargeKinds,parseLabourHours,parseRate} from '../../../packages/jobs/estimate.ts'
import type {MaterialProfile,Estimate,EstimateRevision,ManualCharge,TaxTreatment,ChargeKind} from '../../../packages/jobs/estimate.ts'
import type {TakeoffRevision} from '../../../packages/jobs/roof-takeoff.ts'
import {CommercialWorkspace} from './commercial-workspace'
import {listEstimates,saveEstimate} from './job-store'
const money=(c:number)=>new Intl.NumberFormat('en-AU',{style:'currency',currency:'AUD'}).format(c/100)
type ManualInput={description:string;quantity:string;rate:string;kind:ChargeKind|''}
export function DraftEstimate({jobId,takeoff,profiles,blocked,takeoffRepair}:{takeoffRepair?:QuoteRepair;jobId:string;takeoff?:TakeoffRevision;profiles:MaterialProfile[];blocked:boolean}){
 const [history,setHistory]=useState<EstimateRevision[]|null>(null),[selected,setSelected]=useState(''),[tax,setTax]=useState<TaxTreatment|''>(''),[manual,setManual]=useState<ManualInput[]>([]),[message,setMessage]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false)
 const running=useRef(false)
 useEffect(()=>{let active=true;listEstimates(jobId).then(rows=>{if(active){setHistory(rows);const last=rows[0];if(last){setSelected(last.profile.id);setTax(last.tax);setManual(last.manualCharges.map(r=>({description:r.description,quantity:String(r.quantity),rate:(r.unitRateCents/100).toFixed(2),kind:r.kind??''})))}}},()=>{if(active)setError('Estimate history unavailable.')});return()=>{active=false}},[jobId])
 const profile=profiles.find(p=>p.id===selected)
 const saved=history?.[0]
 let draft:Estimate|null=null,charges:ManualCharge[]=[],validation=''
 try{if(takeoff&&profile&&tax){charges=manual.map(r=>{const rate=parseRate(r.rate);if(rate===null)throw Error('A manual item rate is unset. Enter a price or remove that item.');if(r.kind!=='labour'&&!/^\d+$/.test(r.quantity))throw Error('Enter a whole-number quantity for each non-labour item.');return {description:r.description,quantity:r.kind==='labour'?parseLabourHours(r.quantity):Number(r.quantity),unitRateCents:rate,...(r.kind?{kind:r.kind}:{})}});draft=buildEstimate(takeoff,profile,charges,tax)}}catch(e){validation=e instanceof Error?e.message:'Invalid estimate.'}
 async function save(){
  if(!draft||!profile||!takeoff||!tax||!history||blocked||running.current)return
  running.current=true;setBusy(true);setError('');setMessage('')
  try{const next=await saveEstimate(jobId,takeoff,profile,charges,tax,history[0]?.revision??0);setHistory([next,...history]);setMessage('Estimate revision '+next.revision+' saved')}catch(e){setError(e instanceof Error?e.message:'Could not save estimate.')}finally{running.current=false;setBusy(false)}
 }
 const current=saved&&profiles.find(p=>p.id===saved.profile.id)
 const same=!!draft&&!!saved&&draft.takeoffId===saved.takeoffId&&draft.profile.id===saved.profile.id&&draft.profile.revision===saved.profile.revision&&draft.tax===saved.tax&&charges.length===saved.manualCharges.length&&charges.every((row,i)=>row.description===saved.manualCharges[i]?.description&&row.quantity===saved.manualCharges[i]?.quantity&&row.unitRateCents===saved.manualCharges[i]?.unitRateCents&&row.kind===saved.manualCharges[i]?.kind)
 const repair:QuoteRepair=takeoffRepair??{
  message:saved&&current&&saved.profile.revision!==current.revision
   ?'The rate profile changed. Review the new rates and save an estimate revision.'
   :saved?'Review the current estimate and save a new revision before quoting.':'Save an estimate before creating a quote.',
  label:'Review current estimate',target:draft&&!same&&!blocked&&!busy?'save-estimate-draft':'job-stage-estimate',
 }
 return <><details className="draft-takeoff" id="job-stage-estimate"><summary>Draft estimate</summary><p>Uses saved stock quantities. All rates are entered by the operator. Not a final quote; review exclusions and geometry.</p>
 {saved&&<><p>Saved estimate revision {saved.revision}</p><p>Saved total: {money(saved.totalCents)} · {saved.profile.name} revision {saved.profile.revision}</p>{!same&&<p>Saved snapshot is unchanged; current inputs differ or source is stale. Recalculate estimate r{saved.revision} from the current saved takeoff before quoting.</p>}<details><summary>Estimate history</summary><ul>{history?.map(r=><li key={r.id}>Revision {r.revision} · {money(r.totalCents)} · {r.profile.name} rev {r.profile.revision}
 <details><summary>Quantity and rate sources</summary>
 <p style={{overflowWrap:'anywhere'}}>Measurement {r.measurementId} · takeoff {r.takeoffId} · profile {r.profile.id} · {r.tax}</p>
 {r.lines.map((line,i)=><section key={i}><p>{line.description} · {line.source==='manual'?(line.chargeKind?chargeKinds[line.chargeKind]+' · ':'')+'Manual entry on estimate r'+r.revision:line.source+' · profile r'+r.profile.revision} · {line.unit==='m'?line.quantityMm+' mm':line.quantity+' '+line.unit} × {money(line.unitRateCents)}/{line.unit} = {money(line.amountCents)}</p><EstimateLineSource estimate={r} index={i}/></section>)}
 </details></li>)}</ul></details></>}
 {!takeoff?<p>Save a current roof takeoff first.</p>:<fieldset disabled={busy||history===null||blocked}>
 <label htmlFor="estimate-profile">Estimate material profile</label><select id="estimate-profile" value={selected} onChange={e=>setSelected(e.target.value)}><option value="">Choose profile</option>{profiles.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select>
 {profile&&<p>Sheet rate {profile.sheetRateCents===null?'unset':money(profile.sheetRateCents)+'/m'} · Capping rate {profile.cappingRateCents===null?'unset':money(profile.cappingRateCents)+'/m'}</p>}
 <label htmlFor="estimate-tax">Tax treatment</label><select id="estimate-tax" value={tax} onChange={e=>setTax(e.target.value as TaxTreatment|'')}><option value="">Select explicitly</option><option value="none">No GST applied</option><option value="gst-10">Add 10% GST</option></select>
 <p>Optional, excluding GST: {(['labour','overhead'] as const).map(kind=>chargeKinds[kind]+(manual.some(r=>r.kind===kind)?' entered':' unset')).join(' · ')} · Adjustments {manual.some(r=>r.kind==='surcharge'||r.kind==='discount')?'entered':'unset'}. Unset items are not included.</p>
 {manual.map((r,i)=><section key={i}>
 <div className="field"><label htmlFor={'charge-type-'+i}>Item {i+1} category</label><select id={'charge-type-'+i} value={r.kind} onChange={e=>{const kind=e.target.value as ManualInput['kind'];setManual(manual.map((v,k)=>k===i?{...v,kind,quantity:kind==='discount'||kind==='surcharge'?'1':v.quantity}:v))}}><option value="">Other</option>{(Object.keys(chargeKinds) as ChargeKind[]).map(kind=><option key={kind} value={kind}>{chargeKinds[kind]}</option>)}</select></div>
 <div className="field"><label htmlFor={'charge-desc-'+i}>Item {i+1} description</label><input id={'charge-desc-'+i} value={r.description} maxLength={240} onChange={e=>setManual(manual.map((v,k)=>k===i?{...v,description:e.target.value}:v))}/></div>
 {r.kind!=='surcharge'&&r.kind!=='discount'&&<div className="field"><label htmlFor={'charge-qty-'+i}>Item {i+1} {r.kind==='labour'?'hours':'quantity'}</label><input id={'charge-qty-'+i} inputMode={r.kind==='labour'?'decimal':'numeric'} value={r.quantity} onChange={e=>setManual(manual.map((v,k)=>k===i?{...v,quantity:e.target.value}:v))}/></div>}
 <div className="field"><label htmlFor={'charge-rate-'+i}>Item {i+1} {r.kind==='surcharge'||r.kind==='discount'?'amount ($)':r.kind==='labour'?'rate ($/hour)':'rate ($)'}</label><input id={'charge-rate-'+i} inputMode="decimal" value={r.rate} placeholder="Unset" onChange={e=>setManual(manual.map((v,k)=>k===i?{...v,rate:e.target.value}:v))}/></div>
 <button type="button" onClick={()=>setManual(manual.filter((_,k)=>k!==i))}>Remove item {i+1}</button></section>)}
 <button type="button" disabled={manual.length>=100} onClick={()=>setManual([...manual,{description:'',quantity:'1',rate:'',kind:''}])}>Add manual charge</button>
 {validation&&<p role="alert">{validation}</p>}
 {draft&&<><div className="estimate-lines">{draft.lines.map((l,i)=><div className="panel detail" key={i}><strong>{l.description}</strong><p>{l.source==='manual'?'Manual quantity and rate':`Takeoff r${takeoff?.revision} · roof r${takeoff?.measurementRevision} · rate profile r${draft.profile.revision}`}</p><p>{l.unit==='m'?(l.quantityMm!/1000).toFixed(3):l.quantity} {l.unit} × {money(l.unitRateCents)}</p><p>{money(l.amountCents)}</p></div>)}</div><dl><div><dt>Subtotal</dt><dd>{money(draft.subtotalCents)}</dd></div><div><dt>Tax</dt><dd>{money(draft.taxCents)}</dd></div><div><dt>Total</dt><dd>{money(draft.totalCents)}</dd></div></dl><ul>{draft.warnings.map(w=><li key={w}>{w}</li>)}</ul></>}
 <button type="button" id="save-estimate-draft" className="primary" disabled={!draft||same} onClick={()=>void save()}>Save estimate draft</button></fieldset>}
 {blocked&&<p>Save current measurement and takeoff before saving an estimate.</p>}{message&&<p role="status">{message}</p>}{error&&<p role="alert">{error}</p>}</details>{saved&&current&&saved.profile.revision!==current.revision&&<p role="alert">Outdated rate profile · saved revision {saved.profile.revision}, current revision {current.revision}. Recalculate and save the estimate before quoting.</p>}<CommercialWorkspace jobId={jobId} estimate={saved} blocked={blocked||!same||busy} repair={busy?undefined:repair}/></>
}
