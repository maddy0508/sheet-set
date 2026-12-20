import type {FieldReview} from '../../../packages/jobs/geometry-review.ts'
import {useEffect,useState} from 'react'
import type {RoofMeasurementRevision} from '../../../packages/jobs/roof-geometry.ts'
import {blockers,changes} from '../../../packages/jobs/measurement-release.ts'
import type {Release} from '../../../packages/jobs/measurement-release.ts'
import {releases,signMeasurement} from './job-store'

export function MeasurementRelease({roof,dirty,onRelease,fieldReview,onRefresh}:{fieldReview?:FieldReview;onRefresh:()=>void;onRelease:(release:Release|undefined)=>void;roof:RoofMeasurementRevision;dirty:boolean}){
 const checks=fieldReview?.checks
 const [history,setHistory]=useState<Release[]>(),[busy,setBusy]=useState(false),[error,setError]=useState('')
 const [form,setForm]=useState({operator:'',evidence:'',check:'',uncertainty:'',tolerance:''})
 const [confirmed,confirm]=useState(false),[reviewed,review]=useState(false)
 useEffect(()=>{void releases(roof.jobId).then(rows=>{
  setHistory(rows);onRelease(rows[0])
  const prior=rows[0]?.review
  if(prior)setForm(f=>({...f,check:prior.check,tolerance:String(prior.toleranceMm)}))
 },()=>setError('Release history unavailable.'))},[roof.jobId,onRelease])
 useEffect(()=>{review(false);confirm(false)},[dirty,fieldReview])
 const mm=(s:string)=>/^\d+$/.test(s)?Number(s):NaN
 const input={operator:form.operator,evidence:form.evidence,check:form.check,confirmed,reviewed,uncertaintyMm:mm(form.uncertainty),toleranceMm:mm(form.tolerance),...(checks?.length?{fieldChecks:checks}:{})}
 const issues=[...(fieldReview?.priorIssues??[]),...blockers(roof,input)]
 if(!checks)issues.unshift('Saved field checks could not yet be verified. Reopen this job before signing.')
 if(dirty)issues.unshift('Save current geometry and reopen if stale before review.')
 const previous=history?.[0],diff=previous?changes(previous.roof,roof):[]
 async function sign(){
  if(!history||busy||issues.length)return
  setBusy(true);setError('')
  try{
   const row=await signMeasurement(roof,input,history.length)
   setHistory([row,...history]);onRelease(row);review(false);confirm(false)
  }catch(e){setError(e instanceof Error?e.message:'Release failed.');onRefresh()}finally{setBusy(false)}
 }
 return <details className="draft-takeoff"><summary>Measurement release</summary>
 <p>Device only · included in encrypted backups. For estimating only. Manufacturer rules remain unverified.</p>
 {previous&&<><h3>Changes since release {previous.revision}</h3>
 <p style={{overflowWrap:'anywhere'}}>{dirty?'Unsaved or stale geometry.':diff.join(' · ')||'No geometry changes.'}</p></>}
 <fieldset disabled={busy||!history}>
 {([['operator','Reviewing operator'],['evidence','Field evidence reference'],['uncertainty','Field uncertainty (mm)'],['tolerance','Job tolerance (mm)'],['check','Additional required job check (optional)']] as const).map(([key,label])=><label key={key}>{label}<input value={form[key]} maxLength={200} onChange={e=>{setForm({...form,[key]:e.target.value});review(false);confirm(false)}}/></label>)}
 {form.check.trim()&&<label><input type="checkbox" checked={confirmed} onChange={e=>{confirm(e.target.checked);review(false)}}/>Job check complete</label>}
 <label><input type="checkbox" disabled={dirty} checked={reviewed} onChange={e=>review(e.target.checked)}/>I checked each plane against field evidence</label>
 <p>{roof.source!=='manual-field'?'Proposed':!reviewed?'Draft':issues.length?'Reviewed':'Validated'} · measurement r{roof.revision}</p>
 {!!fieldReview?.priorWarnings.length&&<><strong>Earlier field checks to review</strong><ul>{fieldReview.priorWarnings.map((warning,i)=><li key={i}>{warning}</li>)}</ul></>}
 {issues.length>0&&<><strong>Next release blocked</strong><ul>{issues.map(issue=><li key={issue}>{issue}</li>)}</ul></>}
 <button type="button" disabled={!!issues.length} onClick={()=>void sign()}>Release reviewed measurement</button>
 </fieldset>
 {error&&<p role="alert">{error}</p>}
 {history?.map(r=><details key={r.id}><summary>Released r{r.revision} · measurement r{r.roof.revision} · {r.review.operator}</summary>
 <p>{r.at} · {r.review.evidence} · ±{r.review.uncertaintyMm} mm / {r.review.toleranceMm} mm tolerance · {r.review.check}</p>
 <pre style={{whiteSpace:'pre-wrap',overflowWrap:'anywhere'}}>{JSON.stringify(r,null,2)}</pre></details>)}
 </details>
}
