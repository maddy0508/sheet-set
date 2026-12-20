import type {EstimateRevision} from './estimate.ts'
export type BusinessSnapshot={businessName:string;abn:string;address:string;email:string;phone:string;paymentDetails:string;invoiceTerms:string}
export type CommercialContext={estimate?:EstimateRevision;customerName:string;address:string;business:BusinessSnapshot;sourceCurrent:boolean}
export type QuoteSnapshot={number?:string;issueDate?:string;id:string;revision:number;createdAt:string;estimate:EstimateRevision;customerName:string;address:string;business:BusinessSnapshot;scope:string}
export type Acceptance={quoteId:string;reference:string;recordedAt:string}
export type InvoiceDraft={id:string;quoteId:string;createdAt:string;quote:QuoteSnapshot}
export type Payment={reversalOf?:string;reason?:string;id:string;amountCents:number;reference:string;receivedDate:string;recordedAt:string}
export type ReviewAction={type:'cost';description:string;amountCents:number;replaces?:string}|{type:'close';releaseId:string;quoteHash:string;invoiceHash:string;check:string}|{type:'reopen';reason:string}
export type ReviewEntry=ReviewAction&{id:string;at:string;paymentCount:number}
export type CommercialState={review?:ReviewEntry[];id:string;revision:number;quotes:QuoteSnapshot[];acceptance?:Acceptance;invoice?:InvoiceDraft;issued?:{number:string;dueDate?:string;recordedAt:string};payments:Payment[]}
export type CommercialCommand=ReviewAction|{type:'quote';number?:string;issueDate?:string;estimateId:string;scope:string;reviewed:boolean}|{type:'accept';quoteId:string;reference:string}|{type:'invoice'}|{type:'record-issued';number:string;dueDate?:string}|{type:'reverse';paymentId:string;reason:string}|{type:'payment';amountCents:number;reference:string;receivedDate:string}
export const emptyCommercial=(jobId:string):CommercialState=>({id:jobId,revision:0,quotes:[],payments:[]})
function required(value:string,max:number,label:string){if(typeof value!=='string'||!value.trim()||value.trim().length>max)throw Error(label+' is required (maximum '+max+' characters).');return value.trim()}
function date(value:string,label='received date'){if(!/^\d{4}-\d{2}-\d{2}$/.test(value)||!Number.isFinite(Date.parse(value))||new Date(value).toISOString().slice(0,10)!==value)throw Error('Enter a valid '+label+'.');return value}
function positive(n:number){if(!Number.isSafeInteger(n)||n<=0)throw Error('Enter a positive amount in whole cents.');return n}
export function overdue(state:CommercialState,asOf:string){
 return !!state.issued?.dueDate&&invoiceBalance(state).balanceCents>0&&date(asOf)>state.issued.dueDate
}
export function invoiceBalance(state:CommercialState){
 const total=state.invoice?.quote.estimate.totalCents??0
 const paidCents=state.payments.reduce((s,p)=>s+p.amountCents,0),balanceCents=total-paidCents
 return {paidCents,balanceCents,status:!state.issued?'not-issued':balanceCents===0?'paid':paidCents?'part-paid':'unpaid'}
}
export function profitReview(state:CommercialState){
 const items=new Map<string,ReviewEntry&{type:'cost'}>()
 for(const event of state.review??[])if(event.type==='cost'){
  if(event.replaces)items.delete(event.replaces)
  items.set(event.id,event)
 }
 const revenue=state.issued?state.invoice!.quote.estimate.subtotalCents:null
 const costs=items.size?[...items.values()].reduce((sum,item)=>sum+item.amountCents,0):null
 if(costs!==null&&!Number.isSafeInteger(costs))throw Error('Cost total exceeds safe cents.')
 const profit=costs!==null&&revenue!=null?revenue-costs:null
 return {items:[...items.values()],revenue,costs,profit,margin:profit!==null&&revenue?100*profit/revenue:null,closed:state.review?.at(-1)?.type==='close'}
}
export function closeBlockers(state:CommercialState,release:boolean,quote:boolean,invoice:boolean){
 const problems:string[]=[]
 if(!state.issued)problems.push('Record the external invoice.')
 if(invoiceBalance(state).balanceCents)problems.push('Outstanding invoice balance.')
 if(!release)problems.push('Current measurement sign-off must match the invoiced takeoff.')
 if(!quote)problems.push('Archive the accepted quote PDF.')
 if(!invoice)problems.push('Archive the invoice record PDF.')
 if(profitReview(state).costs===null)problems.push('Enter itemised costs.')
 return problems
}
export function closeoutChecklist(state:CommercialState){
 return {balanceCents:state.issued?invoiceBalance(state).balanceCents:null,costsCents:profitReview(state).costs}
}
// Successful close events already preserve the pay count, source release and
// archive hashes. Reconstruct the checklist from that event's ledger prefix,
// never from the latest live balances or costs after reopening.
export function savedCloseoutChecklist(state:CommercialState,id:string){
 const review=state.review??[],index=review.findIndex(entry=>entry.id===id),event=review[index]
 if(event?.type!=='close')return undefined
 const snapshot={...state,review:review.slice(0,index),payments:state.payments.slice(0,event.paymentCount)}
 return {...closeoutChecklist(snapshot),releaseId:event.releaseId,quoteHash:event.quoteHash,invoiceHash:event.invoiceHash,siteChecks:event.check}
}
export function applyCommercial(state:CommercialState,command:CommercialCommand,input:{id:string;at:string;context:CommercialContext}):CommercialState{
 const {id,at,context}=input
 const next={...state,revision:state.revision+1}
 const summary=profitReview(state)
 if(summary.closed&&command.type!=='reopen')throw Error('Reopen the closed job with a reason first.')
 function append(action:ReviewAction){
  if(!state.issued)throw Error('Record an invoice before reviewing costs.')
  const result={...next,review:[...(state.review??[]),{...action,id,at,paymentCount:state.payments.length}]}
  profitReview(result)
  return result
 }
 switch(command.type){
 case 'cost':{
  const {description,amountCents,replaces}=command
  if(replaces&&!summary.items.some(item=>item.id===replaces))throw Error('Cost has already been revised.')
  if(!Number.isSafeInteger(amountCents)||amountCents<0)throw Error('Enter a non-negative cost in cents.')
  return append({type:'cost',description:required(description,240,'Cost description and source'),amountCents,...(replaces?{replaces}:{})})
 }
 case 'close':{
  const {releaseId,quoteHash,invoiceHash,check}=command
  const problems=closeBlockers(state,releaseId.startsWith('release:'+state.id+':'),/^[a-f0-9]{64}$/.test(quoteHash),/^[a-f0-9]{64}$/.test(invoiceHash))
  if(problems.length)throw Error(problems.join(' '))
  return append({type:'close',releaseId,quoteHash,invoiceHash,check:required(check,240,'Completion check')})
 }
 case 'reopen':
  if(!summary.closed)throw Error('Job is already open.')
  return append({type:'reopen',reason:required(command.reason,240,'Reopen reason')})

 case 'quote':{
  if(state.acceptance)throw Error('An accepted quote exists. Variations are not supported in this version.')
  const estimate=context.estimate
  if(!context.sourceCurrent||!estimate||estimate.id!==command.estimateId||estimate.jobId!==state.id)throw Error('Save a current estimate before creating a quote.')
  if(command.reviewed!==true)throw Error('Confirm review of geometry, rates and exclusions.')
  positive(estimate.totalCents)
  const number=command.number===undefined?undefined:required(command.number,100,'Quote number')
  if(number&&state.quotes.some(q=>q.number?.toLowerCase()===number.toLowerCase()))throw Error('Quote number already recorded.')
  if(command.issueDate&&!number)throw Error('Provide the externally issued quote number.')
  const quote:QuoteSnapshot={...(command.issueDate?{issueDate:date(command.issueDate,'quote issue date')}:{}),...(number?{number}:{}),id,revision:state.quotes.length+1,createdAt:at,estimate:structuredClone(estimate),customerName:required(context.customerName,240,'Customer name'),address:required(context.address,500,'Property address'),business:{...context.business,businessName:required(context.business.businessName,240,'Business name in Settings')},scope:required(command.scope,4000,'Reviewed quote scope')}
  return {...next,quotes:[...state.quotes,quote]}
 }
 case 'accept':{
  const quote=state.quotes.at(-1)
  if(!quote||quote.id!==command.quoteId||state.acceptance)throw Error('Only the latest unaccepted quote can be recorded as accepted.')
  return {...next,acceptance:{quoteId:quote.id,reference:required(command.reference,1000,'Customer acceptance evidence'),recordedAt:at}}
 }
 case 'invoice':{
  const quote=state.quotes.find(q=>q.id===state.acceptance?.quoteId)
  if(!quote||state.invoice)throw Error('One invoice draft requires a recorded accepted quote.')
  return {...next,invoice:{id,quoteId:quote.id,createdAt:at,quote:structuredClone(quote)}}
 }
 case 'record-issued':{
  if(!state.invoice||state.issued)throw Error('An invoice draft with no recorded issue is required.')
  return {...next,issued:{...(command.dueDate?{dueDate:date(command.dueDate,'invoice due date')}:{}),number:required(command.number,100,'External invoice number'),recordedAt:at}}
 }
 case 'reverse':{
  const original=state.payments.find(p=>p.id===command.paymentId)
  if(!state.issued||!original||original.reversalOf)throw Error('Select a posted receipt on this invoice.')
  if(state.payments.some(p=>p.reversalOf===original.id))throw Error('Payment already reversed.')
  const reason=required(command.reason,240,'Correction reason')
  const reference='Reversal '+original.id
  if(state.payments.some(p=>p.reference.toLowerCase()===reference.toLowerCase()))throw Error('Duplicate reversal reference.')
  return {...next,payments:[...state.payments,{id,reversalOf:original.id,reason,reference,amountCents:-original.amountCents,receivedDate:date(at.slice(0,10)),recordedAt:at}]}
 }
 case 'payment':{
  if(!state.invoice||!state.issued)throw Error('Record the externally issued invoice first.')
  const amountCents=positive(command.amountCents),reference=required(command.reference,240,'Unique payment reference')
  if(/^reversal /i.test(reference))throw Error('Reserved reversal reference.')
  if(state.payments.some(p=>p.reference.toLowerCase()===reference.toLowerCase()))throw Error('Payment reference already recorded.')
  if(amountCents>invoiceBalance(state).balanceCents)throw Error('Payment exceeds outstanding invoice balance.')
  return {...next,payments:[...state.payments,{id,amountCents,reference,receivedDate:date(command.receivedDate),recordedAt:at}]}
 }
 }
}
