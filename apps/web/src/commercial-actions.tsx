import {createContext} from 'react'
import type {JobRecord} from '../../../packages/jobs/jobs.ts'
import type {listCommercialSummaries} from './job-store'

export const JobChanged=createContext<(record:JobRecord)=>void>(()=>{})
export const OpenCommercial=createContext<boolean|{kind:'quote'|'invoice';reference:string}>(false)
const currency=new Intl.NumberFormat('en-AU',{style:'currency',currency:'AUD'})

export function CommercialActions({rows,summaries,onOpen}:{
 rows:JobRecord[]
 summaries:Awaited<ReturnType<typeof listCommercialSummaries>>
 onOpen:(record:JobRecord)=>void
}){
 const actions=rows.flatMap(record=>{
  const state=summaries.get(record.job.id)
  if(!state?.quotes.length||state.invoice&&state.balance<=0)return []
  const label=state.invoice?'Invoice '+state.invoice+' · '+currency.format(state.balance/100)+' outstanding'
    :state.draft?'Review draft invoice'
    :state.accepted?'Accepted quote · Prepare invoice'
    :'Quote revision '+state.quoteCount+' · Awaiting acceptance'
  return [{record,label}]
 })
 if(!actions.length)return null
 return <section className="panel" aria-labelledby="follow-up">
  <h2 className="panel-title" id="follow-up">Commercial follow-up</h2>
  <ul className="job-list">{actions.map(({record,label})=><li key={record.job.id}>
   <button type="button" aria-label={label} aria-describedby={"site-"+record.job.id} className="job-row" onClick={()=>onOpen(record)}>
    <span><strong>{label}</strong><span id={"site-"+record.job.id} className="customer">{record.property.address} · {record.customer.name}</span></span>
   </button>
  </li>)}</ul>
 </section>
}
