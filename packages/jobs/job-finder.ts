import {normaliseSearch} from './jobs.ts'
import type {JobRecord} from './jobs.ts'

export type References={invoice?:string;quotes:string[]}

// Apply archive, status and date filters before looking up related references.
export function findJobs(rows:JobRecord[],refs:ReadonlyMap<string,References>,query:string){
 const q=normaliseSearch(query).trim().replace(/\s+/g,' ')
 const terms=q.split(' ')
 return rows.flatMap(record=>{
  if(!q)return [{record,reason:'',rank:0}]
  const {job,customer,property}=record
  const linked=refs.get(job.id)
  const fields=[
   ['Customer',customer.name],['Address',property.address],['Job '+job.id,job.id],
   ...(linked?.invoice?[['Invoice '+linked.invoice,linked.invoice]]:[]),
   ...(linked?.quotes??[]).map(id=>['Quote '+id,id])
  ].map(([label,value])=>({label,value:normaliseSearch(value!)}))
  if(!terms.every(term=>fields.some(f=>f.value.includes(term))))return []
  const exact=fields.filter(f=>f.value===q)
  const matching=exact.length?exact:fields.filter(f=>terms.some(term=>f.value.includes(term)))
  const rank=matching.some(f=>f.value===q)?0:matching.some(f=>f.value.startsWith(q))?1:2
  return [{record,reason:matching.map(f=>f.label).join(' · '),rank}]
 }).sort((a,b)=>a.rank-b.rank)
}
