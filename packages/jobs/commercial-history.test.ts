import {test} from 'node:test'
import assert from 'node:assert/strict'
import {applyCommercial,emptyCommercial,invoiceBalance} from './commercial.ts'
import type {CommercialCommand,CommercialContext} from './commercial.ts'
import {parseCommercialHistory,planCommercialSync,parseCommercialSnapshot} from './commercial-history.ts'
const id=(n:number)=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0')
const estimate={id:id(2),jobId:id(1),totalCents:11000} as CommercialContext['estimate']
const context:CommercialContext={estimate,customerName:'Fixture',address:'Fixture Rd',business:{businessName:'Fixture Roofing',abn:'',address:'',email:'',phone:'',paymentDetails:'',invoiceTerms:''},sourceCurrent:true}
let seq=10
const step=(s:ReturnType<typeof emptyCommercial>,command:CommercialCommand)=>applyCommercial(s,command,{id:id(++seq),at:'2026-12-18T00:00:00Z',context})
const q=step(emptyCommercial(id(1)),{type:'quote',estimateId:id(2),scope:'Roof',reviewed:true})
const a=step(q,{type:'accept',quoteId:q.quotes[0]!.id,reference:'Email'})
const i=step(a,{type:'invoice'})
const issued=step(i,{type:'record-issued',number:'INV-1'})
const payment={type:'payment' as const,amountCents:3000,reference:'Receipt 1',receivedDate:'2026-12-18'}
const paid=step(issued,payment)
test('replays immutable commercial snapshots and exact estimate source',()=>{
 for(const s of [q,a,i,issued,paid])assert.deepEqual(parseCommercialHistory(s,[estimate!]),s)
 assert.equal(invoiceBalance(paid).balanceCents,8000)
 assert.throws(()=>parseCommercialHistory(paid,[]))
 assert.throws(()=>parseCommercialHistory({...paid,revision:99},[estimate!]))
 const tamper=structuredClone(paid);tamper.invoice!.quote.estimate.totalCents=1
 assert.throws(()=>parseCommercialHistory(tamper,[estimate!]))
 const over=structuredClone(paid);over.payments[0]!.amountCents=11001
 assert.throws(()=>parseCommercialHistory(over,[estimate!]))
 const noIssue={...paid,issued:undefined,revision:paid.revision-1}
 assert.throws(()=>parseCommercialHistory(noIssue,[estimate!]))
 assert.throws(()=>parseCommercialSnapshot([q,q]))
})
test('only exact prefix histories converge, without merging competing payment records',()=>{
 assert.equal(planCommercialSync(null,q),'pull')
 assert.equal(planCommercialSync(q,null),'push')
 assert.equal(planCommercialSync(q,paid),'pull')
 assert.equal(planCommercialSync(paid,q),'push')
 assert.equal(planCommercialSync(paid,structuredClone(paid)),'match')
 const concurrent=step(issued,{...payment,reference:'Receipt 2'})
 assert.equal(planCommercialSync(paid,concurrent),'hold')
 const revised=step(q,{type:'quote',estimateId:id(2),scope:'New scope',reviewed:true})
 assert.equal(planCommercialSync(a,revised),'hold')
})
test('receipt corrections are append-only and reject repeat, wrong allocation and altered cents',()=>{
 const reverse={type:'reverse' as const,paymentId:paid.payments[0]!.id,reason:'Wrong bank reference'}
 const corrected=step(paid,reverse)
 assert.deepEqual(parseCommercialHistory(corrected,[estimate!]),corrected)
 assert.equal(corrected.payments[1]!.amountCents,-3000)
 assert.throws(()=>step(corrected,reverse))
 assert.throws(()=>step(paid,{...reverse,paymentId:'another-job'}))
 assert.throws(()=>step(paid,{...reverse,reason:' '}))
 const changed=structuredClone(corrected)
 changed.payments[1]!.amountCents=-2999
 assert.throws(()=>parseCommercialHistory(changed,[estimate!]))
 assert.equal(planCommercialSync(paid,corrected),'pull')
 assert.equal(planCommercialSync(corrected,corrected),'match')
})

import {makeArchive,verifyArchive} from './document-archive.ts'
test('PDF archive binds exact issued invoice, bytes and artwork metadata',async()=>{
 const qid=issued.invoice!.quoteId
 const row=await makeArchive(issued,'invoice',qid,btoa('%PDF-1.7\nfixture\n%%EOF'),null,issued.issued!.recordedAt)
 await verifyArchive(paid,row)
 await assert.rejects(verifyArchive(paid,{...row,base64:btoa('%PDF-1.7\nchanged\n%%EOF')}))
 await assert.rejects(verifyArchive(paid,{...row,artwork:'other'}))
 await assert.rejects(verifyArchive({...paid,issued:{...paid.issued!,number:'other'}},row))
})
import {profitReview} from './commercial.ts'
test('closeout requires paid invoice, costs and evidence, retaining cost changes and reopening reason',()=>{
 const close={type:'close' as const,check:'Site cleared',releaseId:'release:'+paid.id+':1',invoiceHash:'1'.repeat(64),quoteHash:'2'.repeat(64)}
 const base={...estimate!,subtotalCents:10000}
 const start=structuredClone(paid)
 start.quotes[0]!.estimate=base
 start.invoice!.quote.estimate=base
 assert.equal(profitReview(start).profit,null)
 assert.throws(()=>step(start,close),/Outstanding/)
 const settled=step(start,{...payment,amountCents:8000,reference:'Receipt final'})
 assert.equal(invoiceBalance(settled).status,'paid')
 assert.throws(()=>step(settled,close),/costs/)
 const first=step(settled,{type:'cost',description:'Material receipt 1',amountCents:8000})
 const revised=step(first,{type:'cost',description:'Material receipt 2',amountCents:7000,replaces:first.review![0]!.id})
 assert.equal(profitReview(revised).profit,3000)
 assert.equal(profitReview(revised).margin,30)
 assert.throws(()=>step(revised,{...close,releaseId:''}),/sign-off/)
 const closed=step(revised,close)
 assert.throws(()=>step(closed,{type:'reopen',reason:' '}))
 assert.throws(()=>step(closed,payment))
 const open=step(closed,{type:'reopen',reason:'Warranty visit'})
 assert.deepEqual(parseCommercialHistory(open,[base]),open)
 assert.equal(profitReview(open).closed,false)
 assert.equal(planCommercialSync(closed,open),'pull')
})

import {overdue} from './commercial.ts'
test('external quote is a separate frozen revision and due date follows corrected balances',()=>{
 const command={type:'quote' as const,estimateId:estimate!.id,scope:'New scope',reviewed:true,issueDate:'2026-12-17'}
 assert.throws(()=>step(q,command),/number/)
 const recorded=step(q,{...command,number:'Q-001'})
 assert.deepEqual(recorded.quotes[0],q.quotes[0])
 assert.deepEqual(parseCommercialHistory(recorded,[estimate!]),recorded)
 assert.throws(()=>step(recorded,{...command,number:'q-001'}),/already/)
 const dated=step(i,{type:'record-issued',number:'INV-002',dueDate:'2026-12-18'})
 assert.equal(overdue(dated,'2026-12-18'),false)
 assert.equal(overdue(dated,'2026-12-19'),true)
 const settled=step(dated,{...payment,amountCents:11000})
 assert.equal(overdue(settled,'2026-12-19'),false)
 const reversed=step(settled,{type:'reverse',paymentId:settled.payments[0]!.id,reason:'Misposted'})
 assert.equal(overdue(reversed,'2026-12-19'),true)
 assert.deepEqual(parseCommercialHistory(reversed,[estimate!]),reversed)
})
