import {test} from 'node:test'
import assert from 'node:assert/strict'
import {applyCommercial,emptyCommercial,invoiceBalance} from './commercial.ts'
import type {CommercialContext,CommercialCommand} from './commercial.ts'
const estimate={id:'e1',jobId:'j1',revision:1,createdAt:'2026-12-18',status:'draft',takeoffId:'t1',measurementId:'m1',profile:{id:'p1',revision:1,name:'Profile',coverWidthMm:762,sheetRateCents:1000,cappingRateCents:null},lines:[{description:'Sheets',unit:'m',quantityMm:10000,unitRateCents:1000,amountCents:10000,source:'sheet-stock'}],subtotalCents:10000,taxCents:1000,totalCents:11000,tax:'gst-10',warnings:[],manualCharges:[]} as CommercialContext['estimate']
const context:CommercialContext={estimate,customerName:'Test customer',address:'Test address',business:{businessName:'Test business',abn:'',address:'',email:'',phone:'',paymentDetails:'',invoiceTerms:''},sourceCurrent:true}
let n=0
const apply=(state:ReturnType<typeof emptyCommercial>,command:CommercialCommand,ctx=context)=>applyCommercial(state,command,{id:'id-'+(++n),at:'2026-12-18T00:00:00Z',context:ctx})
test('quote snapshots preserve estimate, customer and business and only latest can be accepted',()=>{
 const start=emptyCommercial('j1')
 const one=apply(start,{type:'quote',estimateId:'e1',scope:'Roofing',reviewed:true})
 const two=apply(one,{type:'quote',estimateId:'e1',scope:'Revised scope',reviewed:true})
 assert.equal(two.quotes.length,2)
 assert.equal(one.quotes.length,1)
 assert.equal(two.quotes[0]!.estimate.totalCents,11000)
 assert.throws(()=>apply(two,{type:'accept',quoteId:one.quotes[0]!.id,reference:'Email'}))
 const accepted=apply(two,{type:'accept',quoteId:two.quotes[1]!.id,reference:'Email confirmation'})
 assert.throws(()=>apply(accepted,{type:'quote',estimateId:'e1',scope:'New',reviewed:true}))
 assert.throws(()=>apply(start,{type:'quote',estimateId:'e1',scope:'Roof',reviewed:true},{...context,sourceCurrent:false}))
})
test('invoice requires accepted quote; payment requires external invoice reference and cannot exceed balance',()=>{
 let s=apply(emptyCommercial('j1'),{type:'quote',estimateId:'e1',scope:'Roofing',reviewed:true})
 assert.throws(()=>apply(s,{type:'invoice'}))
 s=apply(s,{type:'accept',quoteId:s.quotes[0]!.id,reference:'Accepted by email'})
 s=apply(s,{type:'invoice'})
 assert.equal(s.invoice!.quoteId,s.quotes[0]!.id)
 assert.throws(()=>apply(s,{type:'invoice'}))
 const payment={type:'payment' as const,amountCents:3000,reference:'Bank transfer 123',receivedDate:'2026-12-18'}
 assert.throws(()=>apply(s,payment))
 s=apply(s,{type:'record-issued',number:'INV-123'})
 s=apply(s,payment)
 assert.deepEqual(invoiceBalance(s),{paidCents:3000,balanceCents:8000,status:'part-paid'})
 assert.throws(()=>apply(s,{...payment,amountCents:8001}))
 assert.throws(()=>apply(s,payment))
 s=apply(s,{...payment,amountCents:8000,reference:'Bank transfer 456'})
 assert.equal(invoiceBalance(s).status,'paid')
})
test('unreviewed estimate and cross-job source are rejected',()=>{
 assert.throws(()=>apply(emptyCommercial('j1'),{type:'quote',estimateId:'e1',scope:'Roof',reviewed:false}))
 assert.throws(()=>apply(emptyCommercial('j2'),{type:'quote',estimateId:'e1',scope:'Roof',reviewed:true}))
})
