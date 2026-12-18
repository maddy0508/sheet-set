import type {JobRecord,JobActivity} from './jobs.ts'
import {isUnacknowledged} from './sync.ts'
import type {OutboxEntry} from './sync.ts'
const uuid=(v:unknown):v is string=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v)
const stamp=(v:unknown)=>typeof v==='string'&&Number.isFinite(Date.parse(v))
const statuses=['draft','active','completed','archived']
const object=(v:unknown)=>v&&typeof v==='object'&&!Array.isArray(v)?v as Record<string,unknown>:{}
export function parseJobSnapshot(value:unknown):JobRecord[]{
 if(!Array.isArray(value)||value.length>5000)throw Error('Invalid or oversized server job snapshot.')
 const ids=new Set<string>(),customers=new Set<string>(),properties=new Set<string>()
 return value.map(raw=>{
  const r=object(raw),j=object(r.job),c=object(r.customer),p=object(r.property)
  if(!uuid(j.id)||!uuid(c.id)||!uuid(p.id)||j.customerId!==c.id||j.propertyId!==p.id||ids.has(j.id)||customers.has(c.id)||properties.has(p.id)||typeof j.status!=='string'||!statuses.includes(j.status)||typeof j.revision!=='number'||!Number.isSafeInteger(j.revision)||j.revision<0||j.revision>2147483647||!stamp(j.createdAt)||typeof j.notes!=='string'||j.notes.length>100000||typeof c.name!=='string'||!c.name.trim()||c.name.length>1000||typeof p.address!=='string'||!p.address.trim()||p.address.length>2000||!Array.isArray(j.activity))throw Error('Invalid server job record.')
  const activityIds=new Set<string>()
  for(const rawEvent of j.activity){const e=object(rawEvent);if(!uuid(e.id)||activityIds.has(e.id)||!stamp(e.at)||(e.kind!=='edited'&&e.kind!=='status_changed')||(e.kind==='status_changed'&&(!statuses.includes(String(e.from))||!statuses.includes(String(e.to)))))throw Error('Invalid server activity.');activityIds.add(e.id)}
  ids.add(j.id);customers.add(c.id);properties.add(p.id)
  return {job:{id:j.id,customerId:c.id,propertyId:p.id,status:j.status as JobRecord['job']['status'],revision:j.revision,notes:j.notes,createdAt:j.createdAt as string,activity:j.activity as JobActivity[]},customer:{id:c.id,name:c.name},property:{id:p.id,address:p.address}}
 })
}
function identity(a:JobRecord,b:JobRecord){return a.customer.id===b.customer.id&&a.property.id===b.property.id&&Date.parse(a.job.createdAt)===Date.parse(b.job.createdAt)}
function equal(a:JobRecord,b:JobRecord){return identity(a,b)&&a.job.status===b.job.status&&a.job.notes===b.job.notes&&a.customer.name===b.customer.name&&a.property.address===b.property.address}
export function planIncomingJobs(local:JobRecord[],entries:OutboxEntry[],remote:JobRecord[]){
 const byId=new Map(local.map(r=>[r.job.id,r])),customerOwner=new Map(local.map(r=>[r.customer.id,r.job.id])),propertyOwner=new Map(local.map(r=>[r.property.id,r.job.id]))
 const pending=new Set(entries.filter(isUnacknowledged).map(e=>e.mutation.job.id))
 const accepted:JobRecord[]=[];let held=0
 for(const row of remote){
  const current=byId.get(row.job.id),revision=row.job.revision??0,old=current?.job.revision??0
  if(pending.has(row.job.id)||(customerOwner.has(row.customer.id)&&customerOwner.get(row.customer.id)!==row.job.id)||(propertyOwner.has(row.property.id)&&propertyOwner.get(row.property.id)!==row.job.id)||(current&&(!identity(current,row)||old>revision||(old===revision&&!equal(current,row))))){held++;continue}
  accepted.push(row)
 }
 return {accepted,held}
}

/** Cursor is a transaction-ordered server sequence, not a lossy JS timestamp. */
export type JobCursor = string
export type JobChange = {cursor:JobCursor;record:JobRecord}
export type JobPage = {cursor:JobCursor;rows:JobChange[]}
export type JobPullCheckpoint = {cursor:JobCursor;held:JobChange[]}
const validCursor=(v:unknown):v is JobCursor=>typeof v==='string'&&/^(0|[1-9]\d{0,18})$/.test(v)&&BigInt(v)<=9223372036854775807n
export function parseJobPage(value:unknown,after:JobCursor):JobPage{
 if(!validCursor(after)||!Array.isArray(value)||value.length>100)throw Error('Invalid job page.')
 const records=parseJobSnapshot(value.map(v=>object(v).record))
 let cursor=after
 const rows=value.map((v,i)=>{
  const next=object(v).cursor
  if(!validCursor(next)||BigInt(next)<=BigInt(cursor))throw Error('Invalid job cursor ordering.')
  cursor=next
  return {cursor,record:records[i]!}
 })
 return {cursor,rows}
}
/** Reconsider previously held rows even when the server has no new changes. */
export function planIncomingPage(local:JobRecord[],entries:OutboxEntry[],checkpoint:JobPullCheckpoint,page:JobPage){
 const candidates=new Map(checkpoint.held.map(change=>[change.record.job.id,change]))
 for(const change of page.rows)candidates.set(change.record.job.id,change)
 const plan=planIncomingJobs(local,entries,[...candidates.values()].map(c=>c.record))
 const accepted=new Set(plan.accepted.map(row=>row.job.id))
 return {cursor:page.cursor,held:[...candidates.values()].filter(c=>!accepted.has(c.record.job.id)),accepted:plan.accepted}
}
