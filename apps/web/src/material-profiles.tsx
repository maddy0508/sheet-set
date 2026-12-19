import {useEffect,useState,useRef} from 'react'
import {parseRate} from '../../../packages/jobs/estimate.ts'
import type {MaterialProfile} from '../../../packages/jobs/estimate.ts'
import {listMaterialProfiles,saveMaterialProfile} from './job-store'
const blank=()=>({name:'',cover:'',sheet:'',cap:''})
export function MaterialProfiles({onDirty,connected=false}:{onDirty:(dirty:boolean)=>void;connected?:boolean}){
 const [profiles,setProfiles]=useState<MaterialProfile[]|null>(null),[selected,setSelected]=useState(''),[input,setInput]=useState(blank),[message,setMessage]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false)
 const running=useRef(false)
 const profile=profiles?.find(p=>p.id===selected)
 const fields=(p?:MaterialProfile)=>p?{name:p.name,cover:String(p.coverWidthMm),sheet:p.sheetRateCents===null?'':(p.sheetRateCents/100).toFixed(2),cap:p.cappingRateCents===null?'':(p.cappingRateCents/100).toFixed(2)}:blank()
 const dirty=JSON.stringify(input)!==JSON.stringify(fields(profile))
 useEffect(()=>{let active=true;listMaterialProfiles().then(rows=>{if(active)setProfiles(rows)},()=>{if(active)setError('Profiles could not be loaded.')});return()=>{active=false}},[])
 useEffect(()=>{onDirty(dirty||busy);return()=>onDirty(false)},[dirty,busy,onDirty])
 function select(id:string){if(dirty&&!window.confirm('Discard unsaved material profile changes?'))return;setSelected(id);setInput(fields(profiles?.find(p=>p.id===id)));setMessage('');setError('')}
 async function save(event:React.FormEvent){
  event.preventDefault();if(!profiles||running.current)return
  running.current=true;setBusy(true);setMessage('');setError('')
  try{
   if(!/^\d+$/.test(input.cover.trim()))throw Error('Enter whole millimetres for effective cover width.')
   const next=await saveMaterialProfile({id:profile?.id??crypto.randomUUID(),revision:profile?.revision??1,name:input.name,coverWidthMm:Number(input.cover),sheetRateCents:parseRate(input.sheet),cappingRateCents:parseRate(input.cap)},profile?.revision??0)
   setProfiles([...profiles.filter(p=>p.id!==next.id),next]);setSelected(next.id);setInput(fields(next));setMessage('Material profile saved')
  }catch(e){setError(e instanceof Error?e.message:'Profile could not be saved.')}finally{running.current=false;setBusy(false)}
 }
 return <section className="panel detail"><h2>Material profiles & pricing</h2><p>Operator-entered effective cover widths and AUD rates per metre, excluding GST. Blank rates are unknown. No manufacturer compliance or default prices inferred.</p>
 <label htmlFor="material-select">Edit material profile</label><select id="material-select" value={selected} disabled={!profiles||busy} onChange={e=>select(e.target.value)}><option value="">New profile</option>{profiles?.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select>
 <form onSubmit={save}><fieldset disabled={!profiles||busy}>{([['name','Material profile name'],['cover','Effective cover width (mm)'],['sheet','Sheet rate ($/m)'],['cap','Capping rate ($/m)']] as const).map(([key,label])=><div className="field" key={key}><label htmlFor={'material-'+key}>{label}</label><input id={'material-'+key} value={input[key]} inputMode={key==='name'?'text':'decimal'} onChange={e=>{setInput({...input,[key]:e.target.value});setMessage('')}}/></div>)}
 <div className="actions"><button type="button" disabled={!dirty} onClick={()=>{setInput(fields(profile));setMessage('')}}>Discard profile edits</button><button type="submit" className="primary" disabled={!dirty}>Save material profile</button></div></fieldset></form>
 {message&&<p role="status">{message}</p>}{error&&<p role="alert">{error}</p>}<p className="muted">{connected?'Saved locally · Sync jobs to share profiles.':'Device only.'} Existing saved estimates retain their original rates.</p></section>
}
