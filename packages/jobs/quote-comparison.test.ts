import {test} from 'node:test'
import assert from 'node:assert/strict'
import type {QuoteSnapshot} from './commercial.ts'
import type {EstimateLine,EstimateRevision} from './estimate.ts'
import {compareQuoteDraft} from './quote-comparison.ts'

const line=(quantity:number,rate:number):EstimateLine=>({description:'Site labour',unit:'hour',source:'manual',chargeKind:'labour',quantity,unitRateCents:rate,amountCents:quantity*rate})
const estimate=(lines:EstimateLine[],totalCents:number):EstimateRevision=>({id:'same-job-estimate',jobId:'same-job',revision:1,createdAt:'2026-12-21',takeoffId:'takeoff',measurementId:'roof',profile:{id:'p',revision:1,name:'Fixture',coverWidthMm:762,sheetRateCents:null,cappingRateCents:null},lines,tax:'none',taxCents:0,totalCents,subtotalCents:totalCents,status:'draft',manualCharges:[],warnings:[]})
const quote=(old:EstimateRevision):QuoteSnapshot=>({id:'q',revision:1,createdAt:'2026-12-21',scope:'Replace roof',customerName:'Fixture',address:'Fictional',estimate:old,business:{businessName:'Fixture',abn:'',address:'',phone:'',email:'',paymentDetails:'',invoiceTerms:''}})

test('quote comparison preserves original and reports quantity, rate, cents and scope',()=>{
 const old=quote(estimate([line(1,5000)],5000)), current=estimate([line(2,6000)],12000)
 const previous=structuredClone(old), candidate=structuredClone(current)
 assert.deepEqual(compareQuoteDraft(old,current,'Replace roof and flashings'),{
  lines:[{before:line(1,5000),after:line(2,6000)}],scopeChanged:true,totalDeltaCents:7000
 })
 assert.deepEqual(old,previous)
 assert.deepEqual(current,candidate)
 assert.equal(compareQuoteDraft(old,current,' Replace roof ').scopeChanged,false)
})
test('duplicate lines match unchanged values first and do not invent ambiguous pairings',()=>{
 const previous=quote(estimate([line(1,4000),line(2,5000),line(3,6000)],32000))
 const current=estimate([line(3,6000),line(4,4000),line(5,5000)],59000)
 const changed=compareQuoteDraft(previous,current,'Replace roof')
 assert.deepEqual(changed.lines,[{before:line(1,4000),after:null},{before:line(2,5000),after:null},{before:null,after:line(4,4000)},{before:null,after:line(5,5000)}])
 assert.equal(compareQuoteDraft(previous,estimate([...previous.estimate.lines].reverse(),32000),'Replace roof').lines.length,0)
})
